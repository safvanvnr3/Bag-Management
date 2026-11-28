import unittest,tempfile,copy,json,base64,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store
class Reliability(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.d=Store(self.tmp.name);self.s=self.d.get();self.row={'scope':'mms','office':'o1','type':'t11','closed':'Origin','number':'ABC0000000001','qty':1}
 def tearDown(self):self.d.db.close();self.tmp.cleanup()
 def change(self,op,**p):
  r=self.d.mutate(dict(id=self.s['id'],rev=self.s['rev'],op=op,**p));self.s=r['state'];return r
 def test_replace_preserves_receipts_and_batch(self):
  self.change('import',rows=[self.row],filename='test',quantitiesOnly=True);batch=self.s['batches'][0]['id']
  self.change('table',scope='mms',closed='Origin',replace=True,cells=[dict(office='o1',type='t11',qty=2)])
  self.assertEqual(self.change('import',rows=[self.row],skipDuplicates=True)['added'],0)
  self.assertEqual(self.change('deleteBatch',batchId=batch)['removed'],1);self.assertEqual(sum(b['qty'] for b in self.s['bags']),1)
 def test_replace_below_import_is_atomic(self):
  self.change('import',rows=[self.row],filename='test',quantitiesOnly=True);before=self.d.backup()
  with self.assertRaisesRegex(ValueError,'below imported'):self.change('table',scope='mms',closed='Origin',replace=True,cells=[dict(office='o1',type='t11',qty=0)])
  self.assertEqual(before,self.d.backup())
 def test_queue_survives_reopen_exactly_once_manual(self):
  row={**self.row,'number':'','qty':3};item={'qid':'queue-one','sid':self.s['id'],'row':row}
  self.d.queue_action({'operation':'enqueue','item':item});self.d.db.close();self.d=Store(self.tmp.name)
  self.assertEqual(len(self.d.queue_action({})),1)
  request=dict(op='add',id=self.s['id'],rev=self.s['rev'],rows=[row],queueId=item['qid'])
  self.d.mutate(request);r=self.d.mutate(request);self.assertTrue(r['replayed']);self.assertEqual(sum(b['qty'] for b in r['state']['bags']),3);self.assertEqual(self.d.queue_action({}),[])
  self.s=r['state'];restored=self.d.undo(dict(id=self.s['id'],rev=self.s['rev']));self.assertEqual(restored['bags'],[])
  self.assertTrue(self.d.mutate(request)['replayed']) # acknowledgment must never resurrect an undone scan
 def test_failed_retry_and_discard(self):
  item={'qid':'queue-two','sid':self.s['id'],'row':self.row};self.d.queue_action({'operation':'enqueue','item':item});self.d.queue_action({'operation':'failed','item':{**item,'error':'retry me'}})
  self.assertEqual(self.d.queue_action({})[0]['error'],'retry me');self.d.queue_action({'operation':'discard','item':item});self.assertEqual(self.d.queue_action({}),[])
 def test_large_restore(self):
  data=self.d.backup();data['sets']=[copy.deepcopy(data['sets'][0]) for _ in range(2001)]
  self.assertEqual(self.d.verify_backup(data)['sets'],2001);result=self.d.restore(data);self.assertEqual(result['count'],2001);self.assertEqual(len(self.d.list_sets()),2002)
 def test_restore_corrupt_pdf_atomic(self):
  data=self.d.backup();data['sets'][0]['prints']=[{'name':'bad.pdf','data':base64.b64encode(b'%PDF-1.7').decode()+'!!!!'}]
  with self.assertRaises(Exception):self.d.restore(data)
  self.assertEqual(len(self.d.list_sets()),1)
 def test_incremental_add_does_not_rewrite_old_bags(self):
  self.change('add',rows=[self.row]);log=[];self.d.db.set_trace_callback(log.append)
  self.change('add',rows=[{**self.row,'number':'OTHER'}]);self.d.db.set_trace_callback(None)
  self.assertEqual(len([x for x in log if x.startswith('INSERT INTO bags')]),1)
  self.assertFalse(any(x.startswith('DELETE FROM bags') for x in log))
if __name__=='__main__':unittest.main()
