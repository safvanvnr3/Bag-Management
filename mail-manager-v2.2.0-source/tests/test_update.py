import base64,copy,hashlib,json,sqlite3,sys,tempfile,time,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store,bag_key

class UpdateTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.store=Store(self.temp.name);self.s=self.store.get()
 def tearDown(self):self.store.db.close();self.temp.cleanup()
 def row(self,n='',**extra):return {'scope':'mms','office':'o1','type':'t18','closed':'Sample Centre','number':n,'qty':1,**extra}
 def change(self,op,**p):
  r=self.store.mutate({'op':op,'id':self.s['id'],'rev':self.s['rev'],**p});self.s=r['state'];return r
 def test_quantity_grouping_cross_mode_duplicates_and_undo(self):
  self.change('add',rows=[self.row('EXISTING',type='t11'),self.row('',qty=4,type='t11')])
  rows=[self.row('Q001'),self.row('Q002'),self.row('q001'),self.row('Q003',office='o2',type='t11'),self.row('EXISTING',type='t11')]
  r=self.change('import',rows=rows,quantitiesOnly=True,skipDuplicates=True,filename='counts.xlsx')
  self.assertEqual((r['added'],r['skipped']),(3,2));self.assertEqual(sum(b['qty'] for b in self.s['bags']),8)
  self.assertEqual(sum(bool(b['number']) for b in self.s['bags']),1)
  self.assertEqual([b['qty'] for b in self.s['bags'] if b['type']=='t18'],[2])
  self.assertNotIn('Q001',json.dumps(self.s));self.assertIn(bag_key('Q001'),json.dumps(self.s))
  self.assertEqual(self.change('import',rows=rows,quantitiesOnly=True,skipDuplicates=True)['added'],0)
  self.assertEqual(self.change('import',rows=[self.row('Q001')],skipDuplicates=True)['added'],0)
  rev=self.s['rev']
  with self.assertRaises(ValueError):self.change('import',rows=[self.row('Q004'),self.row('Q001',office='o2')],quantitiesOnly=True,skipDuplicates=True)
  self.assertEqual(self.store.get()['rev'],rev)
  blood=next(b for b in self.s['bags'] if b['type']=='t18')
  self.change('split',record=blood['id'],qty=1,patch={'closed':'Other Centre'})
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),8)
  self.s=self.store.undo({'id':self.s['id'],'rev':self.s['rev']})
  self.assertEqual(next(b for b in self.s['bags'] if b['id']==blood['id'])['qty'],2)
  self.change('edit',ids=[blood['id']],remove=True)
  self.assertEqual(self.change('import',rows=[self.row('Q001')],quantitiesOnly=True)['added'],1)
 def test_handover_and_invalid_quantity_rows(self):
  self.change('import',rows=[self.row('ICH1',scope='ICH')],quantitiesOnly=True)
  self.assertFalse(self.s['bags'][0]['number']);self.assertEqual(self.s['bags'][0]['scope'],'ICH')
  for r in [self.row(''),self.row('BAD SPACE'),self.row('MANY',qty=2)]:
   with self.assertRaises(ValueError):self.change('import',rows=[r],quantitiesOnly=True)
  self.assertEqual(len(self.store.get()['bags']),1)
 def test_names_persist_and_backup_restore(self):
  self.store.remember_from_office('New From Office');self.store.remember_from_office('new from office')
  self.change('ml',scope='ICH',from_office='New ML Origin',to_office='ICH Tirur/2B',mls=1,bags=2)
  self.change('import',rows=[self.row('SOURCE1')],quantitiesOnly=True)
  original=self.s['id'];self.store.new_set({'source':original,'date':'2026-10-29','name':'NEXT'})
  self.store.db.close();self.store=Store(self.temp.name)
  names=self.store.from_offices();self.assertEqual(sum(n.upper()=='NEW FROM OFFICE' for n in names),1)
  self.assertIn('New ML Origin',names);self.assertIn('Sample Centre',names)
  restored=self.store.restore(self.store.backup())
  self.assertEqual(restored['count'],2)
  self.s=restored['state'];self.assertTrue(any(b.get('importKeys') for b in self.s['bags']))
  self.assertEqual(self.change('import',rows=[self.row('SOURCE1')],quantitiesOnly=True,skipDuplicates=True)['added'],0)
 def test_sqlite_restore_preserves_new_metadata(self):
  self.change('import',rows=[self.row('DB001'),self.row('DB002')],quantitiesOnly=True)
  self.store.remember_from_office('Typed Without Bag Entry')
  path=Path(self.temp.name)/'snapshot.sqlite';target=sqlite3.connect(path)
  self.store.db.backup(target);target.close()
  self.s=self.store.restore_sqlite(path)['state']
  self.assertIn('Typed Without Bag Entry',self.store.from_offices())
  self.assertEqual(self.change('import',rows=[self.row('DB001')],skipDuplicates=True)['added'],0)
 def test_upgrade_and_read_only_old_backup(self):
  self.change('add',rows=[self.row('OLD1')]);sid=self.s['id'];fp=self.store.fingerprint(self.s,'mms:r1')
  self.store.save_print({'id':sid,'scope':'mms:r1','fingerprint':fp,'name':'old.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()})
  # This reproduces the previous release's on-disk column layout.
  with self.store.db:
   self.store.db.execute('ALTER TABLE bags DROP COLUMN importKeys');self.store.db.execute('ALTER TABLE prints DROP COLUMN layoutVersion')
   self.store.db.execute("DELETE FROM settings WHERE key LIKE 'from-office%'")
  path=Path(self.temp.name)/'old-backup.sqlite';target=sqlite3.connect(path);self.store.db.backup(target);target.close()
  before=hashlib.sha256(path.read_bytes()).hexdigest()
  self.store.db.close();self.store=Store(self.temp.name);self.s=self.store.get(sid)
  self.assertEqual(self.s['bags'][0]['number'],'OLD1');self.assertEqual(self.s['id'],sid)
  self.assertFalse(self.store.prints(sid)[0]['current']);self.assertIn('Sample Centre',self.store.from_offices())
  self.assertTrue(any('before-v2-0-1' in r['name'] for r in self.store.recovery_list()))
  self.change('import',rows=[self.row('NEW1')],quantitiesOnly=True)
  self.assertEqual(self.store.restore_sqlite(path)['count'],1)
  self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),before)
 def test_pdf_layout_version_round_trip(self):
  self.change('import',rows=[self.row('BLOOD1'),self.row('BLOOD2')],quantitiesOnly=True)
  scope='mms:r1';fp=self.store.fingerprint(self.s,scope)
  self.store.save_print({'id':self.s['id'],'scope':scope,'fingerprint':fp,'name':'new.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()})
  self.assertTrue(self.store.prints(self.s['id'])[0]['current'])
  backup=self.store.backup();self.assertEqual(backup['sets'][0]['prints'][0]['layoutVersion'],'mail-list-v3')
  self.assertTrue(self.store.prints(self.store.restore(backup)['state']['id'])[0]['current'])
 def test_two_thousand_quantity_only_bags(self):
  start=time.perf_counter();rows=[self.row('ONLY'+str(i)) for i in range(2000)]
  self.change('import',rows=rows,quantitiesOnly=True)
  self.assertEqual(len(self.s['bags']),1);self.assertEqual(self.s['bags'][0]['qty'],2000)
  self.assertEqual(self.change('import',rows=rows,skipDuplicates=True)['added'],0)
  print('\n2000 quantity-only import + repeat: %.3f seconds (Linux)'%(time.perf_counter()-start))

if __name__=='__main__':unittest.main(verbosity=2)
