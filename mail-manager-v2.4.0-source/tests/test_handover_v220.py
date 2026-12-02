"""v2.2.0 Mail List Handover: defaults, replace-on-save, carry-over, backup/restore."""
import sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import Store, print_layout, HANDOVER_LAYOUT_VERSION


class HandoverTests(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory(); self.db = Store(self.td.name); self.s = self.db.get()

    def tearDown(self):
        self.db.db.close(); self.td.cleanup()

    def op(self, op, **p):
        r = self.db.mutate({'id': self.s['id'], 'rev': self.s['rev'], 'op': op, **p}); self.s = r['state']; return r

    def defaults(self):
        ml = self.op('handoverDefault', operation='add', kind='ml', scope='2A', from_office='Tirur RMS L2U', to_office='MA Tirur RMS/2A')['default']
        bag = self.op('handoverDefault', operation='add', kind='bag', scope='2A', closed='Kozhikode PH', office='o1', type='t11')['default']
        return ml, bag

    def totals(self, scope='2A'):
        bags = [b for b in self.s['bags'] if b['scope'] == scope]; mls = [m for m in self.s['mls'] if m['scope'] == scope]
        return sum(m['mls'] for m in mls), sum(m['bags'] for m in mls), sum(b['qty'] for b in bags)

    def test_example_two_mls_five_bags_one_loose_is_six(self):
        self.defaults()
        self.op('handoverSave', scope='2A', mls=[{'from_office': 'Tirur RMS L2U', 'to_office': 'MA Tirur RMS/2A', 'mls': 2, 'bags': 5, 'note': ''}],
                bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': [], 'total': 1, 'note': ''}])
        mls, in_mls, loose = self.totals()
        self.assertEqual((mls, in_mls, loose, in_mls + loose), (2, 5, 1, 6))

    def test_repeated_save_and_edit_replace_never_add(self):
        self.defaults()
        payload = dict(scope='2A', mls=[{'from_office': 'Tirur RMS L2U', 'to_office': 'MA Tirur RMS/2A', 'mls': 2, 'bags': 5, 'note': 'Urgent'}],
                       bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': ['abc1234567890', 'ABC1234567891'], 'total': 3, 'note': 'Late'}])
        for _ in range(3): self.op('handoverSave', **payload)
        self.assertEqual(self.totals(), (2, 5, 3))
        self.assertEqual(sorted(b['number'] for b in self.s['bags'] if b['number']), ['ABC1234567890', 'ABC1234567891'])
        self.assertEqual(len([m for m in self.s['mls'] if m['scope'] == '2A']), 1)
        payload['mls'][0]['bags'] = 4; payload['bags'][0]['total'] = 2; payload['bags'][0]['numbers'] = ['ABC1234567891', 'ABC1234567892']
        self.op('handoverSave', **payload)
        self.assertEqual(self.totals(), (2, 4, 2))
        self.assertEqual(sorted(b['number'] for b in self.s['bags'] if b['number']), ['ABC1234567891', 'ABC1234567892'])
        self.assertEqual(self.s['extras']['bagNotes'][0]['note'], 'Late')
        self.assertEqual(len(self.s['extras']['mlNotes']), 1)
        # Clearing a row removes its saved values.
        self.op('handoverSave', scope='2A', mls=[{'from_office': 'Tirur RMS L2U', 'to_office': 'MA Tirur RMS/2A', 'mls': None, 'bags': None, 'note': ''}],
                bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': [], 'total': 0, 'note': ''}])
        self.assertEqual(self.totals(), (0, 0, 0)); self.assertEqual(self.s['extras']['mlNotes'], []); self.assertEqual(self.s['extras']['bagNotes'], [])

    def test_validation_and_duplicate_protection(self):
        self.defaults()
        bad = lambda **b: self.assertRaises(ValueError, self.op, 'handoverSave', scope='2A', mls=[], bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'note': '', **b}])
        bad(numbers=['ABC123'], total=None)
        bad(numbers=['ABC1234567890', 'abc1234567890'], total=None)
        bad(numbers=['ABC1234567890', 'ABC1234567891'], total=1)
        self.op('add', rows=[{'scope': 'mms', 'office': 'o2', 'type': 't11', 'closed': 'X', 'number': 'MMS1234567890', 'qty': 1}])
        with self.assertRaisesRegex(ValueError, 'already recorded in Bag Entry'):
            self.op('handoverSave', scope='2A', mls=[], bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': ['MMS1234567890'], 'total': None, 'note': ''}])
        with self.assertRaises(ValueError):
            self.op('handoverSave', scope='2A', bags=[], mls=[{'from_office': 'Tirur RMS L2U', 'to_office': 'MA Tirur RMS/2A', 'mls': None, 'bags': 3, 'note': ''}])
        with self.assertRaises(ValueError):
            self.op('handoverDefault', operation='add', kind='ml', scope='2A', from_office='tirur rms l2u', to_office='ma tirur rms/2a')
        with self.assertRaises(ValueError):
            self.op('handoverDefault', operation='add', kind='bag', scope='2A', closed='X', office='missing', type='t11')
        self.assertEqual(self.totals(), (0, 0, 0))

    def test_manual_entries_and_imports_are_kept(self):
        self.defaults()
        self.op('add', rows=[{'scope': '2A', 'office': 'o2', 'type': 't12', 'closed': 'Other', 'number': 'MAN1234567890', 'qty': 1}])
        self.op('ml', scope='2A', from_office='Tirur RMS L2U', to_office='ICH Tirur', mls=1, bags=2)
        self.op('import', rows=[{'scope': '2A', 'office': 'o1', 'type': 't11', 'closed': 'Kozhikode PH', 'number': 'IMP1234567890', 'qty': 1}], quantitiesOnly=True, filename='q.xlsx')
        self.op('handoverSave', scope='2A', mls=[], bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': [], 'total': 3, 'note': ''}])
        self.assertEqual(self.totals(), (1, 2, 4))  # 1 manual numbered + 3 (1 imported + 2 manual)
        with self.assertRaisesRegex(ValueError, 'imported'):
            self.op('handoverSave', scope='2A', mls=[], bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': [], 'total': 0, 'note': ''}])

    def test_new_set_carries_only_defaults_and_groups(self):
        self.defaults()
        self.op('destination', operation='add', key='rtn1', name='RTN Kozhikode', group='rtn')
        self.op('handoverSave', scope='2A', mls=[{'from_office': 'Tirur RMS L2U', 'to_office': 'MA Tirur RMS/2A', 'mls': 2, 'bags': 5, 'note': 'x'}],
                bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': ['ABC1234567890'], 'total': 2, 'note': 'y'}])
        n = self.db.new_set({'source': self.s['id'], 'date': '2026-12-01', 'name': 'NEXT'})
        self.assertEqual(n['bags'], []); self.assertEqual(n['mls'], [])
        self.assertEqual(len(n['extras']['defaultMLs']), 1); self.assertEqual(len(n['extras']['defaultBags']), 1)
        self.assertEqual(n['extras']['destinationGroups'], {'rtn1': 'rtn'})
        self.assertNotIn('bagNotes', n['extras']); self.assertNotIn('mlNotes', n['extras'])
        # Old set still opens unchanged.
        old = self.db.get(self.s['id']); self.assertEqual(sum(b['qty'] for b in old['bags']), 2)

    def test_backup_restore_undo_and_destination_delete(self):
        ml, bag = self.defaults()
        self.op('handoverSave', scope='2A', mls=[{'from_office': 'Tirur RMS L2U', 'to_office': 'MA Tirur RMS/2A', 'mls': 1, 'bags': 3, 'note': 'n1'}],
                bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': ['ABC1234567890'], 'total': None, 'note': 'n2'}])
        for restored in (self.db.restore(self.db.backup())['state'],):
            self.assertEqual(len(restored['extras']['defaultMLs']), 1); self.assertEqual(restored['extras']['bagNotes'][0]['note'], 'n2')
            self.assertEqual(restored['extras']['mlNotes'][0]['id'], restored['mls'][0]['id'])
        self.s = self.db.activate(self.s['id'])
        self.op('handoverSave', scope='2A', mls=[], bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': [], 'total': 5, 'note': ''}])
        self.s = self.db.undo({'id': self.s['id'], 'rev': self.s['rev']})
        self.assertEqual(self.totals(), (1, 3, 1))
        self.op('destination', operation='delete', key='2A', moveTo='2B')
        self.assertEqual({d['scope'] for d in self.s['extras']['defaultMLs'] + self.s['extras']['defaultBags'] + self.s['extras']['bagNotes']}, {'2B'})
        self.assertEqual(self.totals('2B'), (1, 3, 1))

    def test_pdf_tracking(self):
        self.defaults()
        self.op('handoverSave', scope='2A', mls=[], bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': [], 'total': 2, 'note': ''}])
        before = self.db.fingerprint(self.s, '2A')
        self.op('handoverSave', scope='2A', mls=[], bags=[{'closed': 'Kozhikode PH', 'office': 'o1', 'type': 't11', 'numbers': [], 'total': 2, 'note': 'Fragile'}])
        self.assertNotEqual(before, self.db.fingerprint(self.s, '2A'))
        self.assertEqual(print_layout('2A'), HANDOVER_LAYOUT_VERSION); self.assertEqual(print_layout('mms:r1'), 'mail-list-v4')

    def test_masters_prune_defaults_for_removed_office(self):
        self.defaults()
        cfg = {k: self.s[k] for k in ('routes', 'offices', 'types', 'destinations', 'aliases')}
        cfg['offices'] = [o for o in cfg['offices'] if o['id'] != 'o1']
        self.op('masters', config=cfg)
        self.assertEqual(self.s['extras']['defaultBags'], [])


if __name__ == '__main__':
    unittest.main()
