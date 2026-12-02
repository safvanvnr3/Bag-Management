"""v2.3.0: users, sessions, Set ownership, one Set per date, master confirmation, receipts side, migration."""
import sqlite3, sys, tempfile, time, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import Store


class AuthTests(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory(); self.db = Store(self.td.name); self.a = self.db.auth
        self.admin = self.a.setup_admin({'emp_id': 'adm1', 'name': 'Admin', 'password': 'secret123'})
        self.a.manage(self.admin, {'operation': 'add', 'emp_id': 'u1', 'name': 'User One', 'password': 'userpass1', 'role': 'user'})
        self.a.manage(self.admin, {'operation': 'add', 'emp_id': 'u2', 'name': 'User Two', 'password': 'userpass2', 'role': 'user'})
        self.u1 = dict(self.a.user('U1')); self.u2 = dict(self.a.user('U2'))

    def tearDown(self):
        self.db.db.close(); self.td.cleanup()

    def test_setup_login_session_and_hashing(self):
        with self.assertRaises(ValueError): self.a.setup_admin({'emp_id': 'x9', 'name': 'X', 'password': 'secret123'})
        self.assertEqual(self.db.get()['created_by'], '')  # v2.3.1: earlier Sets keep a blank owner
        token, user = self.a.login({'emp_id': 'u1', 'password': 'userpass1'})
        self.assertEqual(self.a.session(token)['emp_id'], 'U1')
        with self.assertRaises(PermissionError): self.a.login({'emp_id': 'U1', 'password': 'wrong'})
        row = self.db.db.execute("SELECT * FROM users WHERE emp_id='U1'").fetchone()
        self.assertNotIn('userpass1', ''.join(str(v) for v in tuple(row))); self.assertEqual(row['iterations'], 200000)
        self.db.db.execute('UPDATE sessions SET expires=?', (time.time() - 1,)); self.db.db.commit()
        self.assertIsNone(self.a.session(token))
        token, _ = self.a.login({'emp_id': 'u1', 'password': 'userpass1'})
        self.a.manage(self.admin, {'operation': 'disable', 'emp_id': 'U1'})
        self.assertIsNone(self.a.session(token))
        with self.assertRaises(PermissionError): self.a.login({'emp_id': 'U1', 'password': 'userpass1'})

    def test_admin_guards(self):
        with self.assertRaises(ValueError): self.a.manage(self.admin, {'operation': 'disable', 'emp_id': 'ADM1'})
        with self.assertRaises(ValueError): self.a.manage(self.admin, {'operation': 'role', 'emp_id': 'ADM1', 'role': 'user'})
        with self.assertRaises(ValueError): self.a.manage(self.admin, {'operation': 'add', 'emp_id': 'U1', 'name': 'Dup', 'password': 'xxxxxx'})
        self.a.manage(self.admin, {'operation': 'password', 'emp_id': 'U1', 'password': 'newpass1'})
        self.assertTrue(self.a.verify('U1', 'newpass1')); self.assertFalse(self.a.verify('U1', 'userpass1'))

    def test_ownership(self):
        shared = self.db.get()  # saved before login: blank owner, shared
        row0 = {'scope': 'mms', 'office': 'o1', 'type': 't11', 'closed': 'X', 'number': 'SHR1234567890', 'qty': 1}
        shared = self.db.mutate({'op': 'add', 'id': shared['id'], 'rev': shared['rev'], 'rows': [row0]}, self.u1)['state']
        with self.assertRaisesRegex(PermissionError, 'no owner'): self.db.mutate({'op': 'trash', 'id': shared['id'], 'rev': shared['rev']}, self.u1)
        with self.assertRaisesRegex(PermissionError, 'admin'): self.db.mutate({'op': 'handoverDefault', 'id': shared['id'], 'rev': shared['rev'], 'operation': 'add', 'kind': 'ml', 'scope': '2A', 'from_office': 'A', 'to_office': 'B'}, self.u1)
        self.db.mutate({'op': 'handoverDefault', 'id': shared['id'], 'rev': shared['rev'], 'operation': 'add', 'kind': 'ml', 'scope': '2A', 'from_office': 'A', 'to_office': 'B'}, self.admin)
        s = self.db.new_set({'date': '2026-12-09', 'name': 'ADMIN SET'}, self.admin)  # admin's own Set
        row = {'scope': 'mms', 'office': 'o1', 'type': 't11', 'closed': 'X', 'number': 'ABC1234567890', 'qty': 1}
        with self.assertRaisesRegex(PermissionError, 'Read only'): self.db.mutate({'op': 'add', 'id': s['id'], 'rev': s['rev'], 'rows': [row]}, self.u1)
        with self.assertRaises(PermissionError): self.db.mutate({'op': 'trash', 'id': s['id'], 'rev': s['rev']}, self.u1)
        mine = self.db.new_set({'date': '2026-12-10', 'name': 'U1 SET'}, self.u1)
        self.assertEqual(mine['created_by'], 'U1')
        mine = self.db.mutate({'op': 'add', 'id': mine['id'], 'rev': mine['rev'], 'rows': [row]}, self.u1)['state']
        with self.assertRaises(PermissionError): self.db.mutate({'op': 'add', 'id': mine['id'], 'rev': mine['rev'], 'rows': [dict(row, number='ABC1234567891')]}, self.u2)
        mine = self.db.mutate({'op': 'add', 'id': mine['id'], 'rev': mine['rev'], 'rows': [dict(row, number='ABC1234567892')]}, self.admin)['state']
        mine = self.db.mutate({'op': 'lock', 'id': mine['id'], 'rev': mine['rev']}, self.u1)['state']
        with self.assertRaisesRegex(PermissionError, 'admin'): self.db.mutate({'op': 'unlock', 'id': mine['id'], 'rev': mine['rev']}, self.u1)
        mine = self.db.mutate({'op': 'unlock', 'id': mine['id'], 'rev': mine['rev']}, self.admin)['state']
        with self.assertRaises(PermissionError): self.db.undo({'id': mine['id'], 'rev': mine['rev']}, self.u2)
        self.assertTrue(self.db.can_edit(mine, self.u1) and self.db.can_edit(mine, self.admin) and not self.db.can_edit(mine, self.u2))

    def test_one_set_per_date(self):
        today = self.db.get()['date']
        with self.assertRaisesRegex(ValueError, 'Only one Set'): self.db.new_set({'date': today, 'name': 'X'}, self.admin)
        other = self.db.new_set({'date': '2026-12-11', 'name': 'Y'}, self.u1)
        with self.assertRaisesRegex(ValueError, 'Only one Set'):
            self.db.mutate({'op': 'setup', 'id': other['id'], 'rev': other['rev'], 'date': today, 'name': 'Y', 'dispatch': other['dispatch']}, self.u1)
        other = self.db.mutate({'op': 'trash', 'id': other['id'], 'rev': other['rev']}, self.u1)['state']
        self.db.new_set({'date': '2026-12-11', 'name': 'Z'}, self.u2)  # trashed Sets do not count
        sid = next(s['id'] for s in self.db.list_sets() if s['deleted'])
        with self.assertRaisesRegex(ValueError, 'Only one Set'): self.db.untrash(sid, self.admin)

    def test_master_change_needs_password(self):
        s = self.db.new_set({'date': '2026-12-12', 'name': 'U1'}, self.u1)
        cfg = {k: s[k] for k in ('routes', 'offices', 'types', 'destinations', 'aliases')}
        cfg['offices'] = cfg['offices'] + [{'id': 'onew', 'routeId': 'r1', 'name': 'New SO'}]
        base = {'op': 'masters', 'id': s['id'], 'rev': s['rev'], 'config': cfg}
        for bad in ({}, {'emp_id': 'U1', 'password': 'wrong', 'understood': True}, {'emp_id': 'ADM1', 'password': 'secret123', 'understood': True},
                    {'emp_id': 'U1', 'password': 'userpass1', 'understood': False}):
            with self.assertRaises(PermissionError): self.db.mutate({**base, 'confirm': bad}, self.u1)
        s = self.db.mutate({**base, 'confirm': {'emp_id': 'u1', 'password': 'userpass1', 'understood': True}}, self.u1)['state']
        self.assertTrue(any(o['name'] == 'New SO' for o in s['offices']))
        with self.assertRaises(PermissionError):
            self.db.mutate({'op': 'destination', 'id': s['id'], 'rev': s['rev'], 'operation': 'add', 'key': 'k1', 'name': 'RTN X'}, self.u1)
        self.assertTrue(any(r['action'] == 'MASTER-masters' and r['emp_id'] == 'U1' for r in self.a.audit()))

    def test_receipt_side_and_restore_owner(self):
        s = self.db.get()
        ex = {'receipts': [{'id': 'r1', 'from': 'A', 'type': 't11', 'qty': 2}, {'id': 'r2', 'from': 'B', 'type': 't11', 'qty': 3, 'side': 'section'}]}
        s = self.db.mutate({'op': 'extras', 'id': s['id'], 'rev': s['rev'], 'extras': ex}, self.admin)['state']
        with self.assertRaises(ValueError):
            self.db.mutate({'op': 'extras', 'id': s['id'], 'rev': s['rev'], 'extras': {'receipts': [dict(ex['receipts'][0], side='other')]}}, self.admin)
        b = self.db.backup(); b['sets'][0]['created_by'] = 'GONE1'
        r = self.db.restore(b, self.admin)['state']
        self.assertEqual(r['created_by'], 'ADM1')  # unknown owner -> restoring admin


class MigrationTests(unittest.TestCase):
    def test_old_database_gets_owner_column_with_recovery_copy(self):
        with tempfile.TemporaryDirectory() as td:
            db = Store(td); sid = db.get()['id']; db.db.close()
            con = sqlite3.connect(Path(td) / 'mail-manager-v3.sqlite')
            with con: con.execute('ALTER TABLE sets DROP COLUMN created_by')
            for t in ('users', 'sessions', 'audit'): con.execute('DROP TABLE ' + t)
            con.commit(); con.close()
            db = Store(td)
            self.assertTrue(any('before-v2-3-0' in r['name'] for r in db.recovery_list()))
            self.assertEqual(db.get(sid)['created_by'], '')
            self.assertTrue(db.auth.needs_setup())
            db.auth.setup_admin({'emp_id': 'A1', 'name': 'A', 'password': 'secret123'})
            self.assertEqual(db.get(sid)['created_by'], ''); db.db.close()

    def test_v230_assigned_owners_are_reset_once(self):
        with tempfile.TemporaryDirectory() as td:
            db = Store(td); old = db.get()['id']
            db.auth.setup_admin({'emp_id': 'A1', 'name': 'A', 'password': 'secret123'})
            with db.db:
                db.db.execute("UPDATE sets SET created_by='A1',created='2026-11-01T10:00:00'")  # what v2.3.0 did
                db.db.execute("UPDATE audit SET at='2026-11-02T09:00:00' WHERE action='first-admin-setup'")
                db.db.execute("DELETE FROM settings WHERE key='owner-reset-2.3.1'")
            new = db.new_set({'date': '2026-12-20', 'name': 'NEW'}, {'emp_id': 'A1', 'role': 'admin'})['id']
            db.db.close(); db = Store(td)
            self.assertEqual(db.get(old)['created_by'], ''); self.assertEqual(db.get(new)['created_by'], 'A1')
            with db.db: db.db.execute("UPDATE sets SET created_by='A1' WHERE id=?", (old,))
            db.db.close(); db = Store(td); self.assertEqual(db.get(old)['created_by'], 'A1'); db.db.close()  # only once

    def test_from_office_usage_order(self):
        with tempfile.TemporaryDirectory() as td:
            db = Store(td); s = db.get()
            rows = [{'scope': '2A', 'office': 'o1', 'type': 't11', 'closed': c, 'number': '', 'qty': 1} for c in ('Rare PH',)] + \
                   [{'scope': '2A', 'office': 'o1', 'type': 't11', 'closed': 'Busy PH', 'number': 'BSY123456789' + str(i), 'qty': 1} for i in range(3)] + \
                   [{'scope': '2B', 'office': 'o1', 'type': 't11', 'closed': 'Other PH', 'number': 'OTH1234567890', 'qty': 1}]
            s = db.mutate({'op': 'add', 'id': s['id'], 'rev': s['rev'], 'rows': rows})['state']
            s = db.mutate({'op': 'ml', 'id': s['id'], 'rev': s['rev'], 'scope': '2A', 'from_office': 'busy ph', 'to_office': 'X', 'mls': 1, 'bags': 1})['state']
            u = db.from_usage('2A')
            self.assertEqual([x['name'] for x in u], ['Busy PH', 'Rare PH']); self.assertEqual(u[0]['count'], 4); db.db.close()


if __name__ == '__main__':
    unittest.main()
