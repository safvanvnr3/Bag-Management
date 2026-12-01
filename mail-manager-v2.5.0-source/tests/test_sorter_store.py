"""Storage isolation, optimistic concurrency and backup compatibility."""
import copy,json,sqlite3,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store
import sorter_store as sorter
class SorterTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.store=Store(self.temp.name);self.s=self.store.get();self.sid=self.s['id']
 def tearDown(self):self.store.db.close();self.temp.cleanup()
 def call(self,op,**kw):return sorter.action(self.store.db,{'operation':op,'setId':self.sid,**kw})
 def batch(self):
  b=self.call('new',name='TEST')
  b['files']=[{'id':'file1','name':'sample.xlsx','kind':'Excel','hash':'a'*64,'count':1,'error':''}]
  b['rows']=[{'id':'row1','bag':'ABC1234567890','from':'Origin PH','to':'Kodurmalabar SO','mailListId':'00123','type':'PL','fileId':'file1','row':2,'page':0}]
  b['header']={'from':'Tirur RMS L2U','to':'Destination','date':'2026-11-26'}
  return self.call('save',batchId=b['id'],batch=b)
 def test_sorter_never_changes_bags_counts_master_or_set_revision(self):
  before=self.store.get();b=self.batch();after=self.store.get();self.assertEqual(before,after)
  self.assertEqual(b['rev'],1);self.assertEqual(self.call('get',batchId=b['id']),b)
 def test_restart_and_new_batch_preserve_existing(self):
  b=self.batch();self.store.db.close();self.store=Store(self.temp.name)
  self.assertEqual(self.call('get',batchId=b['id']),b)
  self.call('new',name='SECOND');self.assertEqual(len(self.call('list')),2)
  self.assertEqual(self.call('get',batchId=b['id'])['rows'][0]['mailListId'],'00123')
 def test_stale_revision_does_not_overwrite(self):
  b=self.batch();stale=copy.deepcopy(b);b['name']='Changed';saved=self.call('save',batchId=b['id'],batch=b)
  with self.assertRaisesRegex(ValueError,'another window'):self.call('save',batchId=stale['id'],batch=stale)
  self.assertEqual(self.call('get',batchId=b['id']),saved)
 def test_other_set_cannot_read_or_save_batch(self):
  b=self.batch();self.sid=self.store.new_set({'source':self.sid,'name':'NEXT','date':'2026-11-27'})['id']
  self.assertEqual(self.call('list'),[])
  with self.assertRaises(ValueError):self.call('get',batchId=b['id'])
  with self.assertRaises(ValueError):self.call('save',batchId=b['id'],batch=b)
 def test_invalid_sources_or_decisions_are_atomic(self):
  b=self.batch()
  for patch in [lambda x:x['rows'][0].update(fileId='unknown'),lambda x:x['choices'].update({'ABC1234567890':'unknown'}),lambda x:x['rows'].append(copy.deepcopy(x['rows'][0])),lambda x:x['header'].update(date='2026-02-31')]:
   bad=copy.deepcopy(b);patch(bad)
   with self.assertRaises(ValueError):self.call('save',batchId=b['id'],batch=bad)
   self.assertEqual(self.call('get',batchId=b['id']),b)
 def test_json_backup_restore_keeps_sorter_and_source_ids(self):
  b=self.batch();data=self.store.backup();self.assertEqual(data['sets'][0]['sorterBatches'][0],b)
  restored=self.store.restore(data);self.sid=restored['state']['id'];new=self.call('list')[0]
  self.assertNotEqual(new['id'],b['id']);loaded=self.call('get',batchId=new['id']);self.assertEqual(loaded['rows'],b['rows']);self.assertEqual(loaded['header'],b['header'])
 def test_full_zip_sqlite_restore_keeps_sorter(self):
  b=self.batch();dest=Path(self.temp.name)/'copy.sqlite';db=sqlite3.connect(dest);self.store.db.backup(db);db.close()
  result=self.store.restore_sqlite(dest);self.sid=result['state']['id'];batch=self.call('get',batchId=self.call('list')[0]['id']);self.assertEqual(batch['rows'],b['rows'])
 def test_old_v22_backup_without_sorter_table_restores(self):
  b=self.batch();dest=Path(self.temp.name)/'old.sqlite';db=sqlite3.connect(dest);self.store.db.backup(db);db.execute('DROP TABLE sorter_batches');db.commit();db.close()
  self.sid=self.store.restore_sqlite(dest)['state']['id'];self.assertEqual(self.call('list'),[])
 def test_old_json_without_sorter_archives_restores(self):
  self.batch();data=self.store.backup();del data['sets'][0]['sorterBatches'];self.sid=self.store.restore(data)['state']['id'];self.assertEqual(self.call('list'),[])
 def test_original_corrections_and_choices_round_trip(self):
  b=self.batch();r=b['rows'][0];r['original']={'to':r['to']};r['to']='Downhill SO';b['choices'][r['bag']]='exclude';b=self.call('save',batchId=b['id'],batch=b)
  self.assertEqual(self.call('get',batchId=b['id'])['rows'][0]['original']['to'],'Kodurmalabar SO')
if __name__=='__main__':unittest.main()
