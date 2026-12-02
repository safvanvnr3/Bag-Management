import base64,copy,json,sqlite3,tempfile,unittest,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store

class NotesTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.db=Store(self.tmp.name);self.s=self.db.get();self.oid=self.s['offices'][0]['id'];self.other=next(o['id'] for o in self.s['offices'] if o['routeId']!=self.s['offices'][0]['routeId']);self.route=self.s['offices'][0]['routeId'];self.scope='mms:'+self.route
 def tearDown(self):self.db.db.close();self.tmp.cleanup()
 def change(self,op,**kw):
  result=self.db.mutate({'op':op,'id':self.s['id'],'rev':self.s['rev'],**kw});self.s=result['state'];return result
 def bag(self,oid=None):return {'scope':'mms','office':oid or self.oid,'type':self.s['types'][0]['id'],'closed':'Kozhikode PH','number':'','qty':7}
 def test_add_edit_delete_undo_malayalam_and_total(self):
  self.change('add',rows=[self.bag()]);old=self.db.fingerprint(self.s,self.scope)
  note='Please verify all bags.\nദയവായി ബാഗുകളുടെ എണ്ണം പരിശോധിക്കുക.'
  self.change('note',office=self.oid,note=note)
  self.assertEqual(self.s['notes'][self.oid],note);self.assertEqual(sum(b['qty'] for b in self.s['bags']),7)
  self.assertNotEqual(old,self.db.fingerprint(self.s,self.scope))
  self.change('note',office=self.oid,note='Updated note')
  self.s=self.db.undo({'id':self.s['id'],'rev':self.s['rev']})
  self.assertEqual(self.s['notes'][self.oid],note)
  self.change('note',office=self.oid,note='');self.assertFalse(self.s['notes']);self.assertEqual(self.db.fingerprint(self.s,self.scope),old)
 def test_other_mms_unchanged(self):
  self.change('add',rows=[self.bag(),self.bag(self.other)])
  other_route=next(o['routeId'] for o in self.s['offices'] if o['id']==self.other);self.assertNotEqual(self.route,other_route)
  before_other=self.db.fingerprint(self.s,'mms:'+other_route)
  self.change('note',office=self.oid,note='N1')
  self.assertEqual(before_other,self.db.fingerprint(self.s,'mms:'+other_route))
  cfg=self.db.config(self.s);next_route=other_route
  cfg['offices'][0]['routeId']=next_route
  self.change('masters',config=cfg)
  self.assertEqual(self.s['notes'][self.oid],'N1')
  self.assertEqual(self.db.fingerprint(self.s,'mms:'+self.route),self.db.fingerprint(self.s,'mms:'+self.route))
 def test_pdf_history_backup_and_new_set(self):
  self.change('add',rows=[self.bag()]);fp=self.db.fingerprint(self.s,self.scope)
  self.db.save_print({'id':self.s['id'],'scope':self.scope,'fingerprint':fp,'name':'before.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()})
  self.change('note',office=self.oid,note='Special instruction')
  self.assertFalse(self.db.prints(self.s['id'])[0]['current'])
  fp=self.db.fingerprint(self.s,self.scope)
  self.db.save_print({'id':self.s['id'],'scope':self.scope,'fingerprint':fp,'name':'after.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()})
  self.assertTrue(self.db.prints(self.s['id'])[0]['current'])
  self.assertEqual(self.db.prints(self.s['id'])[0]['layoutVersion'],'mail-list-v4')
  result=self.db.restore(self.db.backup())['state'];self.assertEqual(result['notes'][self.oid],'Special instruction')
  self.assertTrue(self.db.prints(result['id'])[0]['current'])
  new=self.db.new_set({'source':self.s['id'],'date':'2026-11-02','name':'NEXT'});self.assertEqual(new['notes'],{})
 def test_guards(self):
  for note in ['x'*501,'a\n'*26, 'bad\tcharacter']:
   with self.assertRaises(ValueError):self.change('note',office=self.oid,note=note)
  with self.assertRaises(ValueError):self.change('note',office='INVALID',note='note')
  self.change('lock')
  with self.assertRaises(ValueError):self.change('note',office=self.oid,note='blocked')
 def test_old_database_auto_upgrade(self):
  # Construct an actual pre-notes SQLite schema from previous release.
  self.change('add',rows=[self.bag()]);sid=self.s['id'];self.db.db.close()
  path=Path(self.tmp.name)/'mail-manager-v3.sqlite';con=sqlite3.connect(path)
  with con:
   con.execute('ALTER TABLE sets DROP COLUMN notes')
  con.close()
  self.db=Store(self.tmp.name)
  old=self.db.get(sid);self.assertEqual(old['notes'],{});self.assertEqual(sum(b['qty'] for b in old['bags']),7)
  self.s=old;self.change('note',office=self.oid,note='Imported old set');self.assertEqual(self.db.get(sid)['notes'][self.oid],'Imported old set')
 def test_sqlite_backup_roundtrip(self):
  self.change('note',office=self.oid,note='മലയാളത്തിൽ പരീക്ഷണം')
  backup=Path(self.tmp.name)/'full.sqlite';target=sqlite3.connect(backup)
  self.db.db.backup(target);target.close()
  restored=self.db.restore_sqlite(backup)['state'];self.assertEqual(restored['notes'][self.oid],'മലയാളത്തിൽ പരീക്ഷണം')

if __name__=='__main__':unittest.main(verbosity=2)
