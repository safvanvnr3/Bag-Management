import unittest,tempfile,copy,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store
class ReceiptsTemplates(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.d=Store(self.tmp.name);self.s=self.d.get()
 def tearDown(self):self.d.db.close();self.tmp.cleanup()
 def change(self,op,**p):
  self.s=self.d.mutate(dict(id=self.s['id'],rev=self.s['rev'],op=op,**p))['state'];return self.s
 def extra(self):return {'receipts':[{'id':'rec1','from':'Receipt Origin','type':'t11','qty':7}],'templates':[{'id':'tpl1','scope':'ICH','from_office':'Origin','to_office':'Destination','mls':1}]}
 def test_receipt_persistence_and_separate_counts(self):
  self.change('extras',extras=self.extra());self.d.db.close();self.d=Store(self.tmp.name);s=self.d.get()
  self.assertEqual(s['extras']['receipts'][0]['qty'],7);self.assertEqual(s['bags'],[]);self.assertEqual(s['mls'],[]);self.assertIn('Receipt Origin',self.d.from_offices())
 def test_new_set_copies_templates_not_counts_or_notes(self):
  self.change('extras',extras=self.extra());new=self.d.new_set({'source':self.s['id'],'date':'2026-12-02','name':'NEXT'})
  self.assertEqual(len(new['extras']['templates']),1);self.assertNotIn('receipts',new['extras']);self.assertEqual(new['mls'],[])
 def test_notes_restore_and_pdf_freshness(self):
  self.change('ml',scope='ICH',from_office='Origin',to_office='Dest',mls=1,bags=4);mid=self.s['mls'][0]['id'];before=self.d.fingerprint(self.s,'ICH');ex=self.extra();ex['mlNotes']=[{'id':mid,'note':'Handle with care'}];self.change('extras',extras=ex)
  self.assertNotEqual(before,self.d.fingerprint(self.s,'ICH'));backup=self.d.backup();restored=self.d.restore(backup)['state'];self.assertEqual(restored['extras']['mlNotes'][0]['id'],restored['mls'][0]['id']);self.assertEqual(restored['extras']['receipts'][0]['qty'],7)
  self.s=restored;self.change('ml',record=self.s['mls'][0]['id'],remove=True);self.assertEqual(self.s['extras']['mlNotes'],[])
 def test_lock_invalid_and_undo(self):
  self.change('extras',extras=self.extra());before=copy.deepcopy(self.s['extras']);bad=self.extra();bad['receipts'][0]['qty']=-1
  with self.assertRaises(ValueError):self.change('extras',extras=bad)
  self.assertEqual(self.d.get()['extras'],before);self.change('extras',extras={});self.s=self.d.undo({'id':self.s['id'],'rev':self.s['rev']});self.assertEqual(self.s['extras'],before)
  self.change('lock')
  with self.assertRaises(ValueError):self.change('extras',extras={})
 def test_master_edits_preserve_and_deleted_destination_removes_template(self):
  self.change('extras',extras=self.extra());config={k:self.s[k] for k in ('routes','types','offices','destinations','aliases')};self.change('masters',config=config);self.assertEqual(self.s['extras'],self.extra());self.change('destination',operation='delete',key='ICH');self.assertEqual(self.s['extras']['templates'],[])
