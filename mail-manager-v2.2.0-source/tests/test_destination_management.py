import base64,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store

class DestinationManagementTests(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory();self.store=Store(self.t.name);self.s=self.store.get()
        self.sid=self.s['id'];self.office=self.s['offices'][0]['id'];self.type=self.s['types'][0]['id'];self.initial=dict(self.s['destinations'])
    def tearDown(self):
        self.store.db.close();self.t.cleanup()
    def change(self,operation,**kw):
        r=self.store.mutate({'op':'destination','id':self.sid,'rev':self.s['rev'],'operation':operation,**kw})
        self.s=r['state'];return r
    def add(self,key,number,qty=1):
        r=self.store.mutate({'op':'add','id':self.sid,'rev':self.s['rev'],'rows':[{'scope':key,'office':self.office,'type':self.type,'closed':'Tirur RMS','number':number,'qty':qty}]})
        self.s=r['state']
    def ml(self,key):
        r=self.store.mutate({'op':'ml','id':self.sid,'rev':self.s['rev'],'scope':key,'from_office':'Tirur RMS','to_office':'ICH Tirur/2B','mls':2,'bags':6})
        self.s=r['state']
    def test_add_rename_delete_unused_undo_and_set_copy(self):
        self.change('add',key='extra01',name='NEW SECTION')
        self.assertEqual(self.s['destinations']['extra01'],'NEW SECTION')
        self.change('edit',key='extra01',name='UPDATED SECTION')
        self.assertEqual(self.s['destinations']['extra01'],'UPDATED SECTION')
        new=self.store.new_set({'source':self.sid,'date':'2026-11-02','name':'NEXT'})
        self.assertEqual(new['destinations']['extra01'],'UPDATED SECTION')
        self.assertEqual(self.s['destinations']['2A'],self.initial['2A'])
        self.change('delete',key='extra01')
        self.assertNotIn('extra01',self.s['destinations'])
        self.s=self.store.undo({'id':self.sid,'rev':self.s['rev']})
        self.assertEqual(self.s['destinations']['extra01'],'UPDATED SECTION')
    def test_rename_preserves_records_mls_and_stales_pdf(self):
        self.add('2A','B001');self.ml('2A')
        fp=self.store.fingerprint(self.s,'2A')
        self.store.save_print({'id':self.sid,'scope':'2A','fingerprint':fp,'name':'original.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()})
        self.assertTrue(self.store.prints(self.sid)[0]['current'])
        self.change('edit',key='2A',name='NEW MA TIRUR 2A')
        self.assertEqual(self.s['bags'][0]['scope'],'2A')
        self.assertEqual(self.s['mls'][0]['scope'],'2A')
        self.assertEqual(sum(m['bags'] for m in self.s['mls'])+sum(b['qty'] for b in self.s['bags']),7)
        self.assertFalse(self.store.prints(self.sid)[0]['current'])
        self.s=self.store.undo({'id':self.sid,'rev':self.s['rev']})
        self.assertTrue(self.store.prints(self.sid)[0]['current'])
    def test_delete_occupied_requires_valid_transfer_and_is_atomic(self):
        self.add('2A','B002');self.ml('2A');original=self.s['rev']
        for move in (None,'2A','missing'):
            with self.assertRaises(ValueError):self.change('delete',key='2A',moveTo=move)
            self.assertEqual(self.store.get(self.sid)['rev'],original)
        r=self.change('delete',key='2A',moveTo='ICH')
        self.assertEqual(r['movedBags'],1)
        self.assertEqual(r['movedMLs'],1)
        self.assertNotIn('2A',self.s['destinations'])
        self.assertEqual(self.s['bags'][0]['scope'],'ICH')
        self.assertEqual(self.s['mls'][0]['scope'],'ICH')
        self.assertIn('2A',self.initial)
        self.s=self.store.undo({'id':self.sid,'rev':self.s['rev']})
        self.assertEqual(self.s['bags'][0]['scope'],'2A')
        self.assertIn('2A',self.s['destinations'])
    def test_duplicate_locked_and_invalid_actions(self):
        self.change('add',key='extra01',name='ADDED SECTION')
        rev=self.s['rev']
        with self.assertRaises(ValueError):self.change('add',key='extra02',name='ADDED SECTION')
        self.assertEqual(rev,self.store.get(self.sid)['rev'])
        with self.assertRaises(ValueError):self.change('edit',key='no_such',name='BAD')
        with self.assertRaises(ValueError):self.change('delete',key='no_such')
        with self.assertRaises(ValueError):self.change('edit',key='2A',name='')
        with self.assertRaises(ValueError):self.change('nonsense',key='2A')
        r=self.store.mutate({'op':'lock','id':self.sid,'rev':rev});self.s=r['state']
        with self.assertRaises(ValueError):self.change('delete',key='extra01')
    def test_last_destination_cannot_be_removed(self):
        for key in list(self.s['destinations']):
            if len(self.s['destinations'])>1:self.change('delete',key=key)
        last=next(iter(self.s['destinations']))
        with self.assertRaises(ValueError):self.change('delete',key=last)
    def test_history_marks_removed_destination_pdf_stale(self):
        self.add('2A','B009')
        fp=self.store.fingerprint(self.s,'2A')
        self.store.save_print({'id':self.sid,'scope':'2A','fingerprint':fp,'name':'old.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()})
        self.change('delete',key='2A',moveTo='ICH')
        self.assertFalse(self.store.prints(self.sid)[0]['current'])
    def test_masters_cannot_remove_destinations(self):
        config={k:self.s[k] for k in ('routes','offices','types','destinations','aliases')}
        config['destinations']=dict(self.s['destinations']);del config['destinations']['2A']
        with self.assertRaises(ValueError):
            self.store.mutate({'id':self.sid,'rev':self.s['rev'],'op':'masters','config':config})

if __name__=='__main__':unittest.main(verbosity=2)
