"""v2.5.0: guard for old versions (data moved to mail-manager-v3.sqlite), allowed versions, signup with a
temporary ID, New format column mapping and PDF history."""
import base64, sqlite3, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import guard
from core import Store, VERSION


class GuardTests(unittest.TestCase):
    def test_existing_data_moves_once_and_old_name_is_guarded(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            # A pre-2.5.0 database at the old name, with real data.
            con = sqlite3.connect(td / 'mail-manager.sqlite')
            con.execute("CREATE TABLE marker(x)"); con.execute("INSERT INTO marker VALUES('old data')"); con.commit(); con.close()
            db = Store(td)
            self.assertTrue(db.moved_to_v3); self.assertEqual(db.path.name, 'mail-manager-v3.sqlite')
            self.assertEqual(db.db.execute('SELECT x FROM marker').fetchone()[0], 'old data')
            self.assertTrue(any('before-v2-5-0' in r['name'] for r in db.recovery_list()))
            self.assertTrue(guard.is_guard(td / 'mail-manager.sqlite'))
            db.db.close()
            # What an old version does at startup: the guard refuses with a readable message.
            old = sqlite3.connect(td / 'mail-manager.sqlite')
            with self.assertRaisesRegex(sqlite3.IntegrityError, 'old version is blocked'):
                old.execute("INSERT INTO sets(id,date,name,dispatch,config,rev,locked,deleted,created) VALUES('x','2026-12-01','S','D','{}',0,0,0,'now')")
            self.assertIsNone(old.execute('SELECT 1 FROM sets').fetchone()); old.close()
            db = Store(td); self.assertFalse(db.moved_to_v3); db.db.close()  # second start: nothing moves

    def test_fresh_install_also_guards_old_name(self):
        with tempfile.TemporaryDirectory() as td:
            db = Store(td); db.db.close()
            self.assertTrue(guard.is_guard(Path(td) / 'mail-manager.sqlite'))

    def test_real_old_file_put_back_is_kept_as_recovery(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td); Store(td).db.close()
            (td / 'mail-manager.sqlite').unlink()
            con = sqlite3.connect(td / 'mail-manager.sqlite'); con.execute('CREATE TABLE copied(x)'); con.commit(); con.close()
            db = Store(td)
            self.assertTrue(any('old-file-kept' in r['name'] for r in db.recovery_list()))
            self.assertTrue(guard.is_guard(td / 'mail-manager.sqlite')); db.db.close()


class V250Tests(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory(); self.db = Store(self.td.name); self.a = self.db.auth
        self.admin = dict(self.a.setup_admin({'emp_id': 'ADM1', 'name': 'Admin', 'password': 'secret123'}))

    def tearDown(self):
        self.db.db.close(); self.td.cleanup()

    def test_allowed_versions(self):
        self.db.record_version('2.5.0'); self.db.record_version('2.5.97'); self.db.record_version(VERSION)
        with self.assertRaisesRegex(ValueError, 'cannot block'): self.db.set_versions(self.admin, [VERSION])
        v = self.db.set_versions(self.admin, ['2.5.97', '9.9.9'])  # unknown versions are ignored
        self.assertEqual(v['blocked'], ['2.5.97']); self.assertFalse(self.db.version_allowed('2.5.97')); self.assertTrue(self.db.version_allowed(VERSION))
        self.assertEqual(self.db.latest_allowed(), VERSION)
        self.assertTrue(any(r['action'] == 'versions' for r in self.a.audit()))

    def test_signup_temporary_id_approve(self):
        r = self.a.signup({'emp_id': 'emp77', 'name': 'New Clerk', 'password': 'mypass77'})
        self.assertTrue(r['temp_id'].startswith('TMP') and len(r['temp_password']) == 8)
        with self.assertRaisesRegex(PermissionError, 'Waiting for admin approval.*' + r['temp_id']): self.a.login({'emp_id': 'EMP77', 'password': 'mypass77'})
        token, tmp = self.a.login({'emp_id': r['temp_id'], 'password': r['temp_password']})
        actor = self.a.session(token)
        s1 = self.db.new_set({'date': '2031-01-01', 'name': 'T1'}, actor); s2 = self.db.new_set({'date': '2031-01-02', 'name': 'T2'}, actor)
        s3 = self.db.new_set({'date': '2031-01-03', 'name': 'T3'}, actor)  # no Set limit until the decision
        with self.assertRaises(ValueError): self.a.signup({'emp_id': 'EMP77', 'name': 'Again', 'password': 'xxxxxx'})
        self.assertEqual(self.a.pending()[0]['sets'], 3)
        out = self.a.decide(self.admin, {'emp_id': 'EMP77', 'decision': 'approve', 'role': 'user'})
        self.assertEqual(out['movedSets'], 3)
        self.assertIsNone(self.a.session(token)); self.assertIsNone(self.a.verify(r['temp_id'], r['temp_password']))
        self.assertEqual({self.db.get(x['id'])['created_by'] for x in (s1, s2, s3)}, {'EMP77'})
        self.a.login({'emp_id': 'EMP77', 'password': 'mypass77'})
        with self.assertRaises(ValueError): self.a.decide(self.admin, {'emp_id': 'EMP77', 'decision': 'reject'})

    def test_signup_reject_and_reapply(self):
        r = self.a.signup({'emp_id': 'E9', 'name': 'X', 'password': 'pass999'})
        token, _ = self.a.login({'emp_id': r['temp_id'], 'password': r['temp_password']})
        s = self.db.new_set({'date': '2031-02-01', 'name': 'T'}, self.a.session(token))
        self.a.decide(self.admin, {'emp_id': 'E9', 'decision': 'reject'})
        self.assertEqual(self.db.get(s['id'])['created_by'], 'ADM1')
        with self.assertRaisesRegex(PermissionError, 'rejected'): self.a.login({'emp_id': 'E9', 'password': 'pass999'})
        self.a.signup({'emp_id': 'E9', 'name': 'X', 'password': 'pass999b'})  # may apply again
        self.assertEqual(self.a.user('E9')['status'], 'pending')

    def test_column_mapping_and_pdf_history(self):
        m = self.db.column_map()
        self.assertEqual(m['mapping'], {'AC TB': 'TB', 'L': 'MAIL', 'L/E': 'MAIL', 'PL': 'PRCL', 'PKT': 'PKT', 'SPL': 'SPL'})
        self.assertEqual([c['key'] for c in m['columns']], ['TB', 'MAIL', 'BO', 'AC', 'PRCL', 'PKT', 'SPL', 'TC'])
        with self.assertRaises(ValueError): self.db.set_column_map(self.admin, {'PL': 'NOPE'})
        s = self.db.get()
        s = self.db.mutate({'op': 'add', 'id': s['id'], 'rev': s['rev'], 'rows': [{'scope': '2A', 'office': 'o1', 'type': 't11', 'closed': 'K', 'number': '', 'qty': 2}]})['state']
        pdf = base64.b64encode(b'%PDF-1.7\n%%EOF').decode()
        p = {'id': s['id'], 'scope': '2A', 'fingerprint': self.db.fingerprint(s, '2A'), 'name': 'n.pdf', 'data': pdf, 'pdfFormat': 'columns'}
        self.db.save_print(p)
        self.assertTrue(self.db.prints(s['id'])[0]['current'])
        self.db.set_column_map(self.admin, {**m['mapping'], 'SPD': 'TC'})  # mapping change -> PDF needs regenerating
        self.assertFalse(self.db.prints(s['id'])[0]['current'])
        with self.assertRaises(ValueError): self.db.save_print({**p, 'scope': 'mms:r1', 'fingerprint': self.db.fingerprint(s, 'mms:r1')})


if __name__ == '__main__':
    unittest.main()


class AptTests(unittest.TestCase):
    def test_apt_off_routes(self):
        with tempfile.TemporaryDirectory() as td:
            db = Store(td); admin = dict(db.auth.setup_admin({'emp_id': 'A1', 'name': 'A', 'password': 'secret123'}))
            self.assertEqual(db.apt_routes(), {})
            self.assertEqual(db.set_apt_routes(admin, {'TIRURANGADISO': 'KUTTIPPURAM', 'TANURMBRSO': ''}), {'TIRURANGADISO': 'KUTTIPPURAM'})
            with self.assertRaises(ValueError): db.set_apt_routes(admin, {'WANDOORSO': 'X'})
            self.assertEqual(db.apt_routes(), {'TIRURANGADISO': 'KUTTIPPURAM'})
            self.assertTrue(any(r['action'] == 'apt-off-routes' for r in db.auth.audit())); db.db.close()
