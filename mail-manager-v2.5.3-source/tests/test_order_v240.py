"""v2.4.0: order of Default ML / Bag Entries (admin only, carried to new Sets, part of the PDF fingerprint)."""
import sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import Store


class OrderTests(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory(); self.db = Store(self.td.name); self.s = self.db.get()
        self.admin = {'emp_id': 'A1', 'role': 'admin'}; self.user = {'emp_id': 'U1', 'role': 'user'}

    def tearDown(self):
        self.db.db.close(); self.td.cleanup()

    def op(self, actor=None, **p):
        r = self.db.mutate({'id': self.s['id'], 'rev': self.s['rev'], **p}, actor or self.admin); self.s = r['state']; return r

    def test_reorder_bags_and_mls_with_old_templates(self):
        ids = [self.op(op='handoverDefault', operation='add', kind='bag', scope='2A', closed='K', office=o, type='t11')['default'] for o in ('o1', 'o2', 'o3')]
        self.op(op='handoverDefault', operation='add', kind='bag', scope='2B', closed='K', office='o1', type='t11')
        self.op(op='extras', extras={**self.s['extras'], 'templates': [{'id': 'old1', 'scope': '2A', 'from_office': 'Tirur', 'to_office': 'X', 'mls': 1}]})
        ml = self.op(op='handoverDefault', operation='add', kind='ml', scope='2A', from_office='Tirur', to_office='Y')['default']
        fp = self.db.fingerprint(self.s, '2A')
        self.op(op='handoverDefault', operation='order', kind='bag', scope='2A', ids=[ids[2], ids[0], ids[1]])
        self.assertEqual([d['office'] for d in self.s['extras']['defaultBags'] if d['scope'] == '2A'], ['o3', 'o1', 'o2'])
        self.assertEqual(len([d for d in self.s['extras']['defaultBags'] if d['scope'] == '2B']), 1)
        self.assertNotEqual(fp, self.db.fingerprint(self.s, '2A'))
        r = self.op(op='handoverDefault', operation='order', kind='ml', scope='2A', ids=['tpl-old1', ml][::-1])
        new_id = r['mapping']['tpl-old1']
        self.assertEqual([d['to_office'] for d in self.s['extras']['defaultMLs']], ['Y', 'X'])
        self.assertEqual(self.s['extras']['templates'], [])
        self.op(op='handoverDefault', operation='order', kind='ml', scope='2A', ids=[new_id, ml])
        self.assertEqual([d['to_office'] for d in self.s['extras']['defaultMLs']], ['X', 'Y'])
        n = self.db.new_set({'source': self.s['id'], 'date': '2027-01-02', 'name': 'N'}, self.admin)
        self.assertEqual([d['office'] for d in n['extras']['defaultBags'] if d['scope'] == '2A'], ['o3', 'o1', 'o2'])
        self.assertEqual([d['to_office'] for d in n['extras']['defaultMLs']], ['X', 'Y'])

    def test_order_validation_and_admin_only(self):
        a = self.op(op='handoverDefault', operation='add', kind='ml', scope='2A', from_office='F', to_office='A')['default']
        b = self.op(op='handoverDefault', operation='add', kind='ml', scope='2A', from_office='F', to_office='B')['default']
        for bad in ([a], [a, a], [a, b, 'zzz'], 'x'):
            with self.assertRaises(ValueError): self.op(op='handoverDefault', operation='order', kind='ml', scope='2A', ids=bad)
        with self.assertRaises(PermissionError): self.op(self.user, op='handoverDefault', operation='order', kind='ml', scope='2A', ids=[b, a])
        self.op(op='handoverDefault', operation='order', kind='ml', scope='2A', ids=[b, a])
        self.assertEqual([d['to_office'] for d in self.s['extras']['defaultMLs']], ['B', 'A'])


if __name__ == '__main__':
    unittest.main()
