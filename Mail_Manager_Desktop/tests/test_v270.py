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



class CustomOfficeTests(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory(); self.store = Store(self.t.name); self.s = self.store.get()
        self.scope = next(iter(self.s['destinations'])); self.type = self.s['types'][0]['id']

    def tearDown(self):
        self.store.db.close(); self.t.cleanup()

    def mutate(self, op, **kw):
        r = self.store.mutate({'op': op, 'id': self.s['id'], 'rev': self.s['rev'], **kw}); self.s = r['state']; return r

    def test_add_office_not_in_master_for_section_bags_only(self):
        n_master = len(self.s['offices'])
        r = self.mutate('customOffice', name='  Kozhikode   Speed Post Hub ')
        self.assertTrue(r['created']); oid = r['office']
        self.assertEqual(self.s['extras']['customOffices'], [{'id': oid, 'name': 'Kozhikode Speed Post Hub'}])
        self.assertEqual(len(self.s['offices']), n_master)  # Master data unchanged
        # same name again (any case) returns the same office; a Master name returns the Master office
        self.assertEqual(self.mutate('customOffice', name='KOZHIKODE SPEED POST HUB')['office'], oid)
        m = self.s['offices'][0]
        self.assertEqual(self.mutate('customOffice', name=m['name'].lower()), {'state': self.s, 'office': m['id'], 'created': False})
        # Section/RTN: scanned bag and quantity table rows with the new office
        self.mutate('add', rows=[{'scope': self.scope, 'office': oid, 'type': self.type, 'closed': 'Tirur RMS', 'number': 'ABC1234567890', 'qty': 1}])
        self.mutate('table', scope=self.scope, closed='Tirur RMS', replace=False, cells=[{'office': oid, 'type': self.type, 'qty': 4}])
        self.assertEqual(sum(b['qty'] for b in self.s['bags'] if b['office'] == oid), 5)
        # MMS bags cannot use it
        with self.assertRaisesRegex(ValueError, 'Choose a destination office'):
            self.mutate('add', rows=[{'scope': 'mms', 'office': oid, 'type': self.type, 'closed': 'Tirur RMS', 'number': 'ABC1234567891', 'qty': 1}])
        # next Set keeps it (suggestions and default bag entries)
        nxt = self.store.new_set({'source': self.s['id'], 'date': '2031-04-01', 'name': 'NEXT'})
        self.assertEqual(nxt['extras']['customOffices'], self.s['extras']['customOffices'])

    def test_default_bag_entry_and_masters_change_keep_custom_office(self):
        oid = self.mutate('customOffice', name='Feroke SO')['office']
        self.mutate('handoverDefault', operation='add', kind='bag', scope=self.scope, closed='Tirur RMS', office=oid, type=self.type)
        self.assertTrue(any(d['office'] == oid for d in self.s['extras']['defaultBags']))
        cfg = {k: self.s[k] for k in ('routes', 'offices', 'types', 'destinations', 'aliases')}
        self.mutate('masters', config=cfg)
        self.assertTrue(any(d['office'] == oid for d in self.s['extras']['defaultBags']))

    def test_invalid_custom_offices_are_refused(self):
        with self.assertRaises(ValueError): self.mutate('customOffice', name='')
        with self.assertRaises(ValueError): self.mutate('customOffice', name='x' * 71)
        ex = dict(self.s.get('extras', {})); ex['customOffices'] = [{'id': 'x-1', 'name': 'A'}, {'id': 'x-2', 'name': 'a'}]
        with self.assertRaisesRegex(ValueError, 'Duplicate'): self.mutate('extras', extras=ex)
        ex['customOffices'] = [{'id': self.s['offices'][0]['id'], 'name': 'Z'}]
        with self.assertRaisesRegex(ValueError, 'Duplicate'): self.mutate('extras', extras=ex)


if __name__ == '__main__':
    unittest.main()
