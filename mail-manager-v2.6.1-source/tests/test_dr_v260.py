"""v2.6.0: DR Preparation and Error Reports — validation, ownership, admin-only defaults carried to new Sets
(dated for the new Set; tables keep header row + first column), suggestions, PDF history, backup/restore."""
import base64, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import dr_store
from core import Store

P = lambda text, **o: {'t': 'p', 'runs': [{'text': text, 'b': False, 'i': False, 'u': False}], 'align': o.get('align', 'left'), 'size': o.get('size', 'normal'), 'list': o.get('list', False)}
TABLE = {'t': 'table', 'rows': [['Sl.No', 'MMS/RTN', 'PH CLT'], ['1', 'Ponnani MMS', '34'], ['2', 'Manimooly MMS', '197']]}


def report(i='r1', heading='OFFICIAL REPORT DATED 02/12/2026', blocks=None, srm=''):
    return {'id': i, 'heading': heading, 'blocks': blocks if blocks is not None else [P('From the above office to Tirur RMS ML received through RTN.'), TABLE], 'srm': srm}


class DRTests(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory(); self.db = Store(self.td.name)
        self.admin = {'emp_id': 'A1', 'role': 'admin'}; self.user = {'emp_id': 'U1', 'role': 'user'}; self.other = {'emp_id': 'U2', 'role': 'user'}
        self.s = self.db.new_set({'date': '2031-03-02', 'name': 'SET 2B'}, self.user)

    def tearDown(self):
        self.db.db.close(); self.td.cleanup()

    def op(self, actor=None, **p):
        r = self.db.mutate({'id': self.s['id'], 'rev': self.s['rev'], **p}, actor or self.user); self.s = r['state']; return r

    def test_new_set_suggests_office_from_set_name(self):
        self.assertEqual(self.s['extras']['dr'], {'office': 'MA TIRUR RMS/2B', 'reports': []})
        self.assertEqual(dr_store.suggested_office('SET 2A'), 'MA TIRUR RMS/2A')
        self.assertEqual(dr_store.suggested_office('Evening'), 'MA TIRUR RMS')

    def test_save_dr_and_er_with_undo(self):
        dr = {'office': 'MA TIRUR RMS/2B', 'reports': [report(), report('r2', 'KOZHIKKODE RS TMO DATED 02/03/2031', [P('Only 15 LPC bags', align='center', size='large', list=True)], 'Seen')]}
        self.op(op='dr', dr=dr)
        self.assertEqual(self.s['extras']['dr'], dr)
        er = [{'id': 'e1', 'src': 'r2', 'title': 'ER 2 of DR of MA TIRUR RMS/2B Dated 02/03/2031', 'heading': 'KOZHIKKODE RS TMO DATED 02/03/2031', 'blocks': dr['reports'][1]['blocks']}]
        dr['reports'][1]['er'] = 'e1'; self.op(op='dr', dr=dr); self.op(op='er', er=er)
        self.assertEqual(self.s['extras']['er'], er)
        self.s = self.db.undo({'id': self.s['id'], 'rev': self.s['rev']}, self.user) if self.db.undo.__code__.co_argcount > 2 else self.db.undo({'id': self.s['id'], 'rev': self.s['rev']})
        self.assertEqual(self.s['extras'].get('er', []), [])

    def test_validation(self):
        bad = [
            {'office': 'X', 'reports': [report(heading='മലയാളം')]},  # Malayalam text
            {'office': 'X', 'reports': [report(blocks=[{'t': 'table', 'rows': [['a', 'b'], ['c']]}])]},
            {'office': 'X', 'reports': [report(blocks=[{'t': 'img'}])]},
            {'office': 'X', 'reports': [report(blocks=[{**P('x'), 'align': 'justify'}])]},
            {'office': 'X', 'reports': [report(blocks=[{'t': 'p', 'runs': [{'text': 'x', 'b': 'yes'}]}])]},
            {'office': 'X', 'reports': [report(i='bad id!')]},
            {'office': 'X' * 81, 'reports': []},
        ]
        for dr in bad:
            with self.assertRaises(ValueError, msg=str(dr)[:80]):
                self.op(op='dr', dr=dr)
        with self.assertRaisesRegex(ValueError, 'English letters'):
            self.op(op='dr', dr=bad[0])

    def test_ownership_and_admin_only_defaults(self):
        with self.assertRaises(PermissionError):
            self.op(self.other, op='dr', dr={'office': 'X', 'reports': []})
        with self.assertRaisesRegex(PermissionError, 'Only an admin'):
            self.op(op='drDefaults', defaults=[{'id': 'd1', 'name': 'MMS receipts', 'heading': 'OFFICIAL REPORT DATED 02/03/2031', 'blocks': [TABLE]}])
        self.op(self.admin, op='drDefaults', defaults=[{'id': 'd1', 'name': 'MMS receipts', 'heading': 'OFFICIAL REPORT DATED 02/03/2031', 'blocks': [P('MMS Wise details of parcel receipts : -'), TABLE]}])
        self.op(op='dr', dr={'office': 'MA TIRUR RMS/2B-X', 'reports': []})
        n = self.db.new_set({'source': self.s['id'], 'date': '2031-03-03', 'name': 'SET 2A'}, self.user)
        dr = n['extras']['dr']
        self.assertEqual(dr['office'], 'MA TIRUR RMS/2B-X')  # last used office is remembered
        self.assertEqual(len(dr['reports']), 1)
        r = dr['reports'][0]
        self.assertEqual(r['heading'], 'OFFICIAL REPORT DATED 03/03/2031')
        self.assertEqual(r['blocks'][1]['rows'], [['Sl.No', 'MMS/RTN', 'PH CLT'], ['1', '', ''], ['2', '', '']])
        self.assertEqual(r['blocks'][0], P('MMS Wise details of parcel receipts : -'))
        self.assertEqual(r['srm'], ''); self.assertEqual(n['extras']['drDefaults'][0]['id'], 'd1')

    def test_suggestions_and_hide(self):
        self.op(op='dr', dr={'office': 'X', 'reports': [report(heading='KOZHIKKODE RS TMO DATED 02/03/2031'), report('r2', 'KOZHIKKODE RS TMO DATED 05/03/2031')]})
        sug = self.db.dr_suggestions()
        h = next(x for x in sug['headings'] if x['key'] == 'KOZHIKKODE RS TMO DATED {DATE}')
        self.assertEqual(h['count'], 2)
        para = next(x for x in sug['paragraphs'] if x['key'].startswith('From the above office'))
        self.assertEqual(para['value']['runs'][0]['text'], 'From the above office to Tirur RMS ML received through RTN.')
        self.assertIn('Ponnani MMS', [c['key'] for c in sug['cells']])
        self.assertNotIn('34', [c['key'] for c in sug['cells']])  # numbers are not suggested
        sug = self.db.hide_dr_suggestion(para['key'])
        self.assertFalse(any(x['key'] == para['key'] for x in sug['paragraphs']))

    def test_pdf_history_fingerprint_and_backup(self):
        self.op(op='dr', dr={'office': 'X', 'reports': [report()]})
        fp = self.db.fingerprint(self.s, 'dr')
        pdf = base64.b64encode(b'%PDF-1.7 test').decode()
        self.db.save_print({'id': self.s['id'], 'scope': 'dr', 'fingerprint': fp, 'name': 'DR_X_2031-03-02.pdf', 'data': pdf})
        self.db.save_print({'id': self.s['id'], 'scope': 'er', 'fingerprint': self.db.fingerprint(self.s, 'er'), 'name': 'ER.pdf', 'data': pdf})
        hist = self.db.prints(self.s['id'])
        self.assertEqual({(h['scope'], h['current'], h['layoutVersion']) for h in hist}, {('dr', True, 'dr-v1'), ('er', True, 'er-v1')})
        self.op(op='dr', dr={'office': 'X', 'reports': [report(srm='Noted')]})
        self.assertFalse(next(h for h in self.db.prints(self.s['id']) if h['scope'] == 'dr')['current'])
        with self.assertRaisesRegex(ValueError, 'changed during PDF generation'):
            self.db.save_print({'id': self.s['id'], 'scope': 'dr', 'fingerprint': fp, 'name': 'DR.pdf', 'data': pdf})
        b = self.db.backup()
        bs = next(s for s in b['sets'] if s['id'] == self.s['id'])
        self.assertEqual(bs['extras']['dr']['reports'][0]['srm'], 'Noted')
        self.assertEqual(sorted(p['scope'] for p in bs['prints']), ['dr', 'er'])

    def test_old_sets_without_dr_still_validate(self):
        dr_store.validate({})
        dr_store.validate({'templates': []})


if __name__ == '__main__':
    unittest.main()
