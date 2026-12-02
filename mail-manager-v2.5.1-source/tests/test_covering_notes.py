import base64,sqlite3, tempfile, unittest, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store

class CoveringNotesTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.db=Store(self.tmp.name);self.s=self.db.get()
  self.office=self.s['offices'][0]['id'];self.route=self.s['offices'][0]['routeId'];self.scope='mms:'+self.route
  self.other=next(o for o in self.s['offices'] if o['routeId']!=self.route)
  self.mutate('add',rows=[{'scope':'mms','office':self.office,'type':self.s['types'][0]['id'],'closed':'Kozhikode PH','number':'','qty':14}, {'scope':'mms','office':self.other['id'],'type':self.s['types'][0]['id'],'closed':'Kozhikode PH','number':'','qty':11}])
 def tearDown(self):self.db.db.close();self.tmp.cleanup()
 def mutate(self,op,**kw):
  res=self.db.mutate({'op':op,'id':self.s['id'],'rev':self.s['rev'],**kw});self.s=res['state'];return res
 def test_add_edit_delete_undo_and_office_notes_independent(self):
  before=self.db.fingerprint(self.s,self.scope)
  other='mms:'+self.other['routeId'];other_before=self.db.fingerprint(self.s,other)
  self.mutate('note',office=self.office,note='Full ML note')
  fp_full=self.db.fingerprint(self.s,self.scope)
  self.mutate('coveringNote',office=self.office,note='മുൻഗണന നൽകുക')
  self.assertEqual(self.s['coveringNotes'][self.office],'മുൻഗണന നൽകുക')
  self.assertEqual(self.s['notes'][self.office],'Full ML note')
  self.assertNotEqual(fp_full,self.db.fingerprint(self.s,self.scope))
  self.assertEqual(other_before,self.db.fingerprint(self.s,other))
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),25)
  self.mutate('coveringNote',office=self.office,note='Special mail')
  self.s=self.db.undo({'id':self.s['id'],'rev':self.s['rev']})
  self.assertEqual(self.s['coveringNotes'][self.office],'മുൻഗണന നൽകുക')
  self.mutate('coveringNote',office=self.office,note='')
  self.assertFalse(self.s['coveringNotes'])
  self.assertEqual(self.db.fingerprint(self.s,self.scope),fp_full)
  self.mutate('note',office=self.office,note='')
  self.assertEqual(self.db.fingerprint(self.s,self.scope),before)
 def test_pdf_history_and_backup_restore(self):
  fp=self.db.fingerprint(self.s,self.scope)
  dummy=base64.b64encode(b'%PDF-1.7\n%%EOF').decode()
  self.db.save_print({'id':self.s['id'],'scope':self.scope,'fingerprint':fp,'name':'no-note.pdf','data':dummy})
  self.mutate('coveringNote',office=self.office,note='Special despatch')
  self.assertFalse(self.db.prints(self.s['id'])[0]['current'])
  fp=self.db.fingerprint(self.s,self.scope)
  self.db.save_print({'id':self.s['id'],'scope':self.scope,'fingerprint':fp,'name':'with-note.pdf','data':dummy})
  self.assertTrue(self.db.prints(self.s['id'])[0]['current'])
  self.assertEqual(self.db.prints(self.s['id'])[0]['layoutVersion'],'mail-list-v4')
  restored=self.db.restore(self.db.backup())['state']
  self.assertEqual(restored['coveringNotes'][self.office],'Special despatch')
  self.assertTrue(self.db.prints(restored['id'])[0]['current'])
  new=self.db.new_set({'source':self.s['id'],'date':'2026-11-03','name':'NEW SET'})
  self.assertEqual(new['coveringNotes'],{})
 def test_validation_and_locked_set(self):
  for txt in ('x'*121,'bad\nnewline','bad\ttab'):
   with self.assertRaises(ValueError):self.mutate('coveringNote',office=self.office,note=txt)
  with self.assertRaises(ValueError):self.mutate('coveringNote',office='UNKNOWN',note='bad')
  self.mutate('lock')
  with self.assertRaises(ValueError):self.mutate('coveringNote',office=self.office,note='locked')
 def test_migration_existing_database_keeps_sets(self):
  sid=self.s['id'];self.db.db.close();path=Path(self.tmp.name)/'mail-manager-v3.sqlite';con=sqlite3.connect(path)
  with con:con.execute('ALTER TABLE sets DROP COLUMN coveringNotes')
  con.close();self.db=Store(self.tmp.name)
  self.s=self.db.get(sid)
  self.assertEqual(self.s['coveringNotes'],{})
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),25)
  self.mutate('coveringNote',office=self.office,note='Migrated')
  self.assertEqual(self.db.get(sid)['coveringNotes'][self.office],'Migrated')
 def test_database_backup_roundtrip(self):
  self.mutate('coveringNote',office=self.office,note='പ്രത്യേക ബാഗുകൾ')
  path=Path(self.tmp.name)/'backup.sqlite';target=sqlite3.connect(path);self.db.db.backup(target);target.close()
  restored=self.db.restore_sqlite(path)['state']
  self.assertEqual(restored['coveringNotes'][self.office],'പ്രത്യേക ബാഗുകൾ')

if __name__=='__main__':unittest.main(verbosity=2)
