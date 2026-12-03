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
        cols = {r[1] for r in db.execute('PRAGMA table_info(users)')}
        with db:
            # v2.5.0: signup status (active / pending / rejected) and temporary IDs (temp_of = real Employee ID).
            if 'status' not in cols:
                db.execute("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'")
            if 'temp_of' not in cols:
                db.execute("ALTER TABLE users ADD COLUMN temp_of TEXT NOT NULL DEFAULT ''")
        self._activate_pending()

    def _activate_pending(self):
        """v2.7.0: no temporary IDs and no approval. Signups still waiting become normal Users;
        their temporary IDs stop and Sets made with them move to the real Employee ID."""
        with self.db:
            for (eid,) in self.db.execute("SELECT emp_id FROM users WHERE status='pending'").fetchall():
                self.db.execute("UPDATE users SET status='active',role='user',updated=? WHERE emp_id=?", (now(), eid))
                temps = [r[0] for r in self.db.execute('SELECT emp_id FROM users WHERE temp_of=?', (eid,))]
                moved = 0
                for t in temps:
                    self.db.execute("UPDATE users SET disabled=1,status='closed',updated=? WHERE emp_id=?", (now(), t))
                    self.db.execute('DELETE FROM sessions WHERE emp_id=?', (t,))
                    if self.db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sets'").fetchone():
                        moved += self.db.execute('UPDATE sets SET created_by=? WHERE created_by=?', (eid, t)).rowcount
                self.log(eid, 'signup-activated', eid + ' active as User (v2.7.0, no approval); temporary ' +
                         (', '.join(temps) or 'none') + ' closed; ' + str(moved) + ' Sets moved')
            # Temporary IDs whose signup is gone (rejected earlier) also stop.
            for (t,) in self.db.execute("SELECT emp_id FROM users WHERE temp_of<>'' AND disabled=0").fetchall():
                self.db.execute("UPDATE users SET disabled=1,status='closed',updated=? WHERE emp_id=?", (now(), t))
                self.db.execute('DELETE FROM sessions WHERE emp_id=?', (t,))

    # ---- users -------------------------------------------------------------------------
    def needs_setup(self):
        return not self.db.execute('SELECT 1 FROM users LIMIT 1').fetchone()

    def user(self, eid):
        r = self.db.execute('SELECT emp_id,name,role,disabled,created,updated,status,temp_of FROM users WHERE emp_id=?', (eid,)).fetchone()
        return dict(r) if r else None

    def users(self):
        return [dict(r) for r in self.db.execute('SELECT emp_id,name,role,disabled,created,updated,status,temp_of FROM users ORDER BY emp_id')]

    def _insert(self, eid, name, password, role, status='active', temp_of=''):
        salt = secrets.token_bytes(16)
        self.db.execute('INSERT INTO users(emp_id,name,role,salt,hash,iterations,disabled,created,updated,status,temp_of) VALUES(?,?,?,?,?,?,0,?,?,?,?)',
                        (eid, name, role, salt.hex(), digest(password, salt), ITERATIONS, now(), now(), status, temp_of))

    def setup_admin(self, p):
        eid, name, pw = emp_id(p.get('emp_id')), person(p.get('name')), password_ok(p.get('password'))
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            if not self.needs_setup():
                raise ValueError('An admin already exists. Log in instead.')
            self._insert(eid, name, pw, 'admin')
            # v2.3.1: Sets saved before login existed keep a blank owner (shared).
            self.log(eid, 'first-admin-setup', 'Admin ' + eid + ' created; existing sets keep a blank owner.')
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
                if target.get('temp_of'):
                    raise ValueError('A temporary ID cannot change role. Approve the signup instead.')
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

    # ---- v2.7.0 signup: the account is active at once as a normal User (no admin approval) ----
    def signup(self, p):
        eid, name, pw = emp_id(p.get('emp_id')), person(p.get('name')), password_ok(p.get('password'))
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            if self.needs_setup():
                raise ValueError('No admin exists yet. Use First Admin Setup.')
            old = self.user(eid)
            if old and old['status'] != 'rejected':
                raise ValueError('Employee ID ' + eid + ' already has an account. Log in, or ask the admin to reset the password.')
            today = now()[:10]
            if self.db.execute("SELECT COUNT(*) FROM audit WHERE action='signup' AND at>=?", (today,)).fetchone()[0] >= 50:
                raise ValueError('Too many signups today. Try again tomorrow or ask the admin to add you.')
            if old:  # a previously rejected Employee ID may sign up again
                self.db.execute('DELETE FROM users WHERE emp_id=?', (eid,))
            self._insert(eid, name, pw, 'user', 'active')
            self.log(eid, 'signup', name + ' (User, active)')
        return {'emp_id': eid, 'role': 'user'}

    def _keep_admin(self, eid):
        n = self.db.execute("SELECT COUNT(*) FROM users WHERE role='admin' AND disabled=0 AND emp_id<>?", (eid,)).fetchone()[0]
        if not n:
            raise ValueError('Keep at least one active admin.')

    # ---- sessions ----------------------------------------------------------------------
    def login(self, p):
        u = self.verify(p.get('emp_id', ''), p.get('password'))
        if u and u.get('status') == 'rejected':
            raise PermissionError('Your signup was rejected by the admin.')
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
