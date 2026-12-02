"""Version-aware localhost handover. Never terminate a process by name or PID."""
import datetime, json, os, re, sqlite3, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

APP = 'Tirur Mail Manager'

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError('Unexpected redirect from the local app.')

def local_url(value):
    if not isinstance(value, str):
        raise ValueError('Invalid local app address.')
    p = urllib.parse.urlsplit(value)
    if (p.scheme != 'http' or p.hostname != '127.0.0.1' or
            p.username or p.password or not p.port or p.query or p.fragment or
            not re.fullmatch(r'/[A-Za-z0-9_-]+/', p.path)):
        raise ValueError('Invalid local app address.')
    return value

def local_json(url, action=None, timeout=3, key=None):
    local_url(url)
    data = json.dumps({'action': action}).encode() if action else None
    req = urllib.request.Request(url + ('api' if action else 'ping'), data=data,
                                 headers={'Content-Type': 'application/json', **({'X-Launcher-Key': key} if key else {})})
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with opener.open(req, timeout=timeout) as response:
        data = response.read(2 * 1024 * 1024 + 1)
        if len(data) > 2 * 1024 * 1024:
            raise ValueError('The local app response is too large. Exit the old app manually.')
        return json.loads(data)

def running_instance(path):
    try:
        info = json.loads(Path(path).read_text())
        url = local_url(info['url'])
        reply = local_json(url, timeout=1)
        if reply.get('app') == APP:
            # v2.3.0+ servers require login; their launcher key lets a newer version stop them safely.
            return {'url': url, 'version': reply.get('version', ''), 'key': info.get('launcherKey') if isinstance(info.get('launcherKey'), str) else None}
    except (OSError, ValueError, TypeError, KeyError, urllib.error.URLError):
        pass
    return None

def version_tuple(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', value):
        raise ValueError('Could not verify the running version. Use Exit application in the old app, then start this folder again.')
    return tuple(map(int, value.split('.')))

def confirm_switch(old, new):
    message = (f'Mail Manager v{old} is still running in the background.\n'
               f'This folder contains v{new}.\n\n'
               'Finish current scans and save any open form or PDF. Stop entering data before continuing.\n\n'
               f'Switch to v{new} now?\n'
               'Saved sets and PDFs are kept. A recovery copy will be created.\n\n'
               'Yes: close the old service and open the new app.\n'
               'No: keep the old app.')
    if os.name == 'nt':
        import ctypes
        return ctypes.windll.user32.MessageBoxW(None, message, 'Mail Manager update', 0x124) == 6
    raise RuntimeError(message + '\nUse Exit application before relaunching, or --replace-running after saving your work.')

def request_shutdown(instance):
    # Completed transactions are durable. Pending/failed scans need attention
    # in the old window before any version change is attempted.
    pending = local_json(instance['url'], 'queue', key=instance.get('key'))
    if not isinstance(pending, list) or pending:
        raise RuntimeError('The old app has pending or failed scans. Finish or review them in the old app, then run Start_Mail_Manager.cmd again. The old app is still running.')
    if local_json(instance['url'], 'exit', key=instance.get('key')) is not True:
        raise RuntimeError('The old app did not confirm exit. Use Exit application, then try again.')

def acquire_instance_lock(path, timeout=0):
    lock = open(path, 'a+b')
    if os.fstat(lock.fileno()).st_size == 0:
        lock.write(b'0'); lock.flush()
    deadline = time.monotonic() + timeout
    while True:
        try:
            lock.seek(0)
            if os.name == 'nt':
                import msvcrt
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return lock
        except OSError:
            if time.monotonic() >= deadline:
                lock.close()
                raise RuntimeError('The previous Mail Manager has not finished closing. No second database session was started. Wait a moment, then open this folder again.')
            time.sleep(.1)

def recovery_before_update(folder, old, new):
    # Caller holds instance.lock; the old server has closed SQLite, including WAL.
    folder = Path(folder)
    db = folder / 'mail-manager-v3.sqlite'
    if not db.exists():
        db = folder / 'mail-manager.sqlite'  # upgrading from a version before 2.5.0
    if not db.exists():
        raise RuntimeError('The existing database was not found. Update stopped without creating an empty set.')
    dest_dir = folder / 'recovery'
    dest_dir.mkdir(exist_ok=True)
    stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
    dest = dest_dir / f'{stamp}-before-update-{old}-to-{new}.sqlite'
    source = sqlite3.connect(db.resolve().as_uri() + '?mode=ro', uri=True)
    target = sqlite3.connect(dest)
    try:
        source.backup(target)
        if target.execute('PRAGMA quick_check').fetchone()[0] != 'ok':
            raise RuntimeError('Recovery copy validation failed. Update stopped; keep the data folder.')
    finally:
        target.close(); source.close()
    return dest
