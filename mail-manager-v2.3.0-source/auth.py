"""v2.3.0 users, login sessions and activity log. Passwords are stored as PBKDF2-SHA256 hashes."""
import datetime as dt, hashlib, hmac, json, re, secrets, time

ITERATIONS = 200_000
SESSION_HOURS = 12
ROLES = ('admin', 'user')


def now():
    return dt.datetime.now().isoformat(timespec='seconds')


def emp_id(v):
    if not isinstance(v, str) or not re.fullmatch(r'[A-Za-z0-9]{2,20}', v.strip()):
        raise ValueError('Employee ID must be 2-20 English letters or digits.')
    return v.strip().upper()


def person(v):
    if not isinstance(v, str) or not 1 <= len(v.strip()) <= 60 or any(ord(c) < 32 or ord(c) > 126 for c in v):
        raise ValueError('Name must be 1-60 English letters, digits or punctuation.')
    return v.strip()


def password_ok(v):
    if not isinstance(v, str) or not 6 <= len(v) <= 128:
        raise ValueError('Password must be 6-128 characters.')
    return v


def digest(password, salt, iterations=ITERATIONS):
    return hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, iterations).hex()


def token_key(token):
    return hashlib.sha256(token.encode()).hexdigest()


def setup(db):
    db.executescript('''
    CREATE TABLE IF NOT EXISTS users(emp_id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,iterations INTEGER NOT NULL,disabled INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL,updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,emp_id TEXT NOT NULL REFERENCES users(emp_id) ON DELETE CASCADE,created TEXT NOT NULL,expires REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,at TEXT NOT NULL,emp_id TEXT NOT NULL,action TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS audit_at ON audit(id DESC);
    ''')


class Auth:
    def __init__(self, db):
        self.db = db
        setup(db)

    # ---- users -------------------------------------------------------------------------
    def needs_setup(self):
        return not self.db.execute('SELECT 1 FROM users LIMIT 1').fetchone()

    def user(self, eid):
        r = self.db.execute('SELECT emp_id,name,role,disabled,created,updated FROM users WHERE emp_id=?', (eid,)).fetchone()
        return dict(r) if r else None

    def users(self):
        return [dict(r) for r in self.db.execute('SELECT emp_id,name,role,disabled,created,updated FROM users ORDER BY emp_id')]

    def _insert(self, eid, name, password, role):
        salt = secrets.token_bytes(16)
        self.db.execute('INSERT INTO users(emp_id,name,role,salt,hash,iterations,disabled,created,updated) VALUES(?,?,?,?,?,?,0,?,?)',
                        (eid, name, role, salt.hex(), digest(password, salt), ITERATIONS, now(), now()))

    def setup_admin(self, p):
        eid, name, pw = emp_id(p.get('emp_id')), person(p.get('name')), password_ok(p.get('password'))
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            if not self.needs_setup():
                raise ValueError('An admin already exists. Log in instead.')
            self._insert(eid, name, pw, 'admin')
            # Sets created before v2.3.0 belong to the first admin.
            self.db.execute("UPDATE sets SET created_by=? WHERE created_by=''", (eid,))
            self.log(eid, 'first-admin-setup', 'Admin ' + eid + ' created; existing sets assigned to this admin.')
        return self.user(eid)

    def verify(self, eid, password):
        try:
            eid = emp_id(eid)
        except ValueError:
            return None
        r = self.db.execute('SELECT * FROM users WHERE emp_id=?', (eid,)).fetchone()
        if not r or not isinstance(password, str):
            return None
        ok = hmac.compare_digest(r['hash'], digest(password, bytes.fromhex(r['salt']), r['iterations']))
        return dict(r) if ok and not r['disabled'] else None

    def manage(self, actor, p):
        op = p.get('operation')
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            if op == 'add':
                eid = emp_id(p.get('emp_id'))
                if self.user(eid):
                    raise ValueError('Employee ID ' + eid + ' already exists.')
                role = p.get('role', 'user')
                if role not in ROLES:
                    raise ValueError('Invalid role.')
                self._insert(eid, person(p.get('name')), password_ok(p.get('password')), role)
                self.log(actor['emp_id'], 'user-add', eid + ' (' + role + ')')
                return self.users()
            eid = emp_id(p.get('emp_id'))
            target = self.user(eid)
            if not target:
                raise ValueError('User not found.')
            if op == 'rename':
                self.db.execute('UPDATE users SET name=?,updated=? WHERE emp_id=?', (person(p.get('name')), now(), eid))
            elif op == 'password':
                salt = secrets.token_bytes(16)
                self.db.execute('UPDATE users SET salt=?,hash=?,iterations=?,updated=? WHERE emp_id=?',
                                (salt.hex(), digest(password_ok(p.get('password')), salt), ITERATIONS, now(), eid))
                if eid != actor['emp_id']:
                    self.db.execute('DELETE FROM sessions WHERE emp_id=?', (eid,))
            elif op in ('disable', 'enable'):
                if eid == actor['emp_id']:
                    raise ValueError('You cannot disable your own account.')
                if op == 'disable' and target['role'] == 'admin':
                    self._keep_admin(eid)
                self.db.execute('UPDATE users SET disabled=?,updated=? WHERE emp_id=?', (int(op == 'disable'), now(), eid))
                if op == 'disable':
                    self.db.execute('DELETE FROM sessions WHERE emp_id=?', (eid,))
            elif op == 'role':
                role = p.get('role')
                if role not in ROLES:
                    raise ValueError('Invalid role.')
                if role == 'user' and target['role'] == 'admin':
                    if eid == actor['emp_id']:
                        raise ValueError('You cannot remove your own admin role.')
                    self._keep_admin(eid)
                self.db.execute('UPDATE users SET role=?,updated=? WHERE emp_id=?', (role, now(), eid))
            else:
                raise ValueError('Unknown user operation.')
            self.log(actor['emp_id'], 'user-' + op, eid + ('' if op == 'password' else ' ' + json.dumps({k: p[k] for k in ('name', 'role') if k in p})))
        return self.users()

    def _keep_admin(self, eid):
        n = self.db.execute("SELECT COUNT(*) FROM users WHERE role='admin' AND disabled=0 AND emp_id<>?", (eid,)).fetchone()[0]
        if not n:
            raise ValueError('Keep at least one active admin.')

    # ---- sessions ----------------------------------------------------------------------
    def login(self, p):
        u = self.verify(p.get('emp_id', ''), p.get('password'))
        if not u:
            time.sleep(0.4)
            raise PermissionError('Employee ID or password is incorrect, or the account is disabled.')
        token = secrets.token_urlsafe(32)
        with self.db:
            self.db.execute('DELETE FROM sessions WHERE expires<?', (time.time(),))
            self.db.execute('INSERT INTO sessions(token,emp_id,created,expires) VALUES(?,?,?,?)',
                            (token_key(token), u['emp_id'], now(), time.time() + SESSION_HOURS * 3600))
            self.log(u['emp_id'], 'login', '')
        return token, self.user(u['emp_id'])

    def session(self, token):
        if not token:
            return None
        r = self.db.execute('SELECT u.emp_id,u.name,u.role,u.disabled,s.expires FROM sessions s JOIN users u ON u.emp_id=s.emp_id WHERE s.token=?',
                            (token_key(token),)).fetchone()
        if not r or r['disabled'] or r['expires'] < time.time():
            return None
        return {'emp_id': r['emp_id'], 'name': r['name'], 'role': r['role'], 'expires': r['expires']}

    def logout(self, token, actor):
        with self.db:
            self.db.execute('DELETE FROM sessions WHERE token=?', (token_key(token or ''),))
            if actor:
                self.log(actor['emp_id'], 'logout', '')

    # ---- activity log ------------------------------------------------------------------
    def log(self, eid, action, detail=''):
        self.db.execute('INSERT INTO audit(at,emp_id,action,detail) VALUES(?,?,?,?)', (now(), eid or '', action[:60], str(detail)[:500]))

    def record(self, eid, action, detail=''):
        with self.db:
            self.log(eid, action, detail)

    def audit(self, limit=500):
        return [dict(r) for r in self.db.execute('SELECT id,at,emp_id,action,detail FROM audit ORDER BY id DESC LIMIT ?', (max(1, min(int(limit), 5000)),))]
