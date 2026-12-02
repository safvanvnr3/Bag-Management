"""v2.5.0: block Mail Manager versions older than 2.5.0 on this computer (Option A).

Data now lives in mail-manager-v3.sqlite. The old file name, which every earlier version opens, holds a
small "guard" database: its 'sets' table refuses any insert or update with a readable message, so an old
version stops at startup (Windows shows the message in "Mail Manager could not start") and never sees the
real data. Tested with the real v2.1.0, v2.2.0, v2.3.1 and v2.4.0 code."""
import datetime, os, sqlite3
from pathlib import Path

DATA_FILE = 'mail-manager-v3.sqlite'
OLD_FILE = 'mail-manager.sqlite'
MESSAGE = ('MAIL MANAGER: This old version is blocked. Please open the latest version from the new folder '
           '(Start_Mail_Manager.cmd). Ask your admin.')


def is_guard(path):
    try:
        con = sqlite3.connect(Path(path).resolve().as_uri() + '?mode=ro', uri=True)
        try:
            return bool(con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mm_guard'").fetchone())
        finally:
            con.close()
    except sqlite3.DatabaseError:
        return False


def write_guard(path):
    path = Path(path)
    tmp = path.with_name(path.name + '.guard-tmp')
    if tmp.exists():
        tmp.unlink()
    con = sqlite3.connect(tmp)
    try:
        con.executescript(f'''
        CREATE TABLE mm_guard(info TEXT);
        INSERT INTO mm_guard VALUES('{datetime.datetime.now().isoformat(timespec="seconds")} data moved to {DATA_FILE}');
        CREATE TABLE sets(id TEXT PRIMARY KEY,date TEXT,name TEXT,dispatch TEXT,config TEXT,rev INTEGER,locked INTEGER,deleted INTEGER,created TEXT,notes TEXT NOT NULL DEFAULT '{{}}',coveringNotes TEXT NOT NULL DEFAULT '{{}}',created_by TEXT NOT NULL DEFAULT '');
        CREATE TRIGGER mm_guard_insert BEFORE INSERT ON sets BEGIN SELECT RAISE(ABORT,'{MESSAGE}'); END;
        CREATE TRIGGER mm_guard_update BEFORE UPDATE ON sets BEGIN SELECT RAISE(ABORT,'{MESSAGE}'); END;
        ''')
        con.commit()
    finally:
        con.close()
    for extra in ('-wal', '-shm'):
        stale = path.with_name(path.name + extra)
        if stale.exists():
            stale.unlink()
    os.replace(tmp, path)


def prepare(folder, recovery_dir):
    """Return the data file path. Moves an existing pre-2.5.0 database once (after a validated recovery
    copy) and makes sure the guard sits at the old file name."""
    folder = Path(folder)
    new, old = folder / DATA_FILE, folder / OLD_FILE
    moved = False
    if not new.exists() and old.exists() and not is_guard(old):
        recovery_dir.mkdir(exist_ok=True)
        stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
        copy = recovery_dir / f'{stamp}-before-v2-5-0.sqlite'
        src = sqlite3.connect(old)
        try:
            for target in (copy, new.with_name(DATA_FILE + '.moving')):
                dst = sqlite3.connect(target)
                try:
                    src.backup(dst)
                    if dst.execute('PRAGMA quick_check').fetchone()[0] != 'ok':
                        raise RuntimeError('Database copy check failed. Nothing was changed; keep the data folder.')
                finally:
                    dst.close()
        finally:
            src.close()
        os.replace(new.with_name(DATA_FILE + '.moving'), new)
        moved = True
    if old.exists() and not moved and not is_guard(old):
        # A real database at the old name although data was already moved (e.g. copied back by hand):
        # keep it as a recovery copy before the guard takes its place. Nothing is deleted.
        recovery_dir.mkdir(exist_ok=True)
        stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
        src = sqlite3.connect(old); dst = sqlite3.connect(recovery_dir / f'{stamp}-old-file-kept.sqlite')
        try:
            src.backup(dst)
        finally:
            dst.close(); src.close()
    if not old.exists() or not is_guard(old):
        write_guard(old)
    return new, moved
