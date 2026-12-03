"""v2.7.0: admin office order in Master data; Section/RTN bags for offices not in Master data."""
import sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import Store


class OfficeOrderTests(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory(); self.store = Store(self.t.name); a = self.store.auth
        self.admin = dict(a.setup_admin({'emp_id': 'ADM1', 'name': 'Admin', 'password': 'secret123'}))
        a.signup({'emp_id': 'USR1', 'name': 'User', 'password': 'secret456'})
        self.user = a.session(a.login({'emp_id': 'USR1', 'password': 'secret456'})[0])
        self.s = self.store.get()
        self.rid = next(r['id'] for r in self.s['routes'] if sum(o['routeId'] == r['id'] for o in self.s['offices']) >= 3)

    def tearDown(self):
        self.store.db.close(); self.t.cleanup()

    def order(self, ids, actor=None, password='secret123', rid=None):
        actor = actor or self.admin
        r = self.store.mutate({'op': 'officeOrder', 'id': self.s['id'], 'rev': self.s['rev'], 'routeId': rid or self.rid, 'ids': ids,
                               'confirm': {'emp_id': actor['emp_id'], 'password': password, 'understood': True}}, actor)
        self.s = r['state']; return r

    def ids(self, rid=None):
        return [o['id'] for o in self.s['offices'] if o['routeId'] == (rid or self.rid)]

    def test_admin_reorders_one_mms_and_others_keep_places(self):
        before = [o['id'] for o in self.s['offices']]
        others = [(i, o) for i, o in enumerate(before) if o not in self.ids()]
        new = list(reversed(self.ids()))
        self.order(new)
        self.assertEqual(self.ids(), new)
        after = [o['id'] for o in self.s['offices']]
        self.assertEqual(sorted(after), sorted(before))
        self.assertEqual([(i, after[i]) for i, _ in others], others)  # offices of other MMS did not move
        # New Sets carry the order
        nxt = self.store.new_set({'source': self.s['id'], 'date': '2031-03-01', 'name': 'NEXT'}, self.admin)
        self.assertEqual([o['id'] for o in nxt['offices'] if o['routeId'] == self.rid], new)
        self.assertTrue(any(r['action'] == 'MASTER-officeOrder' for r in self.store.auth.audit()))

    def test_only_admin_with_confirmation(self):
        new = list(reversed(self.ids()))
        with self.assertRaisesRegex(PermissionError, 'Only an admin'):
            self.order(new, actor=self.user, password='secret456')
        with self.assertRaisesRegex(PermissionError, 'not confirmed'):
            self.order(new, password='wrong-password')

    def test_list_must_be_the_same_offices(self):
        ids = self.ids()
        for bad in (ids[:-1], ids + [ids[0]], ids[:-1] + ['nope'], 'x'):
            with self.assertRaisesRegex(ValueError, 'office list changed'):
                self.order(bad)
        with self.assertRaisesRegex(ValueError, 'MMS not found'):
            self.order(ids, rid='no-such-route')


if __name__ == '__main__':
    unittest.main()
