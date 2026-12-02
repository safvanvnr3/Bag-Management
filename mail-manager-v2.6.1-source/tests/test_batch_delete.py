import unittest
import test_update

class BatchDeleteTests(unittest.TestCase):
 setUp=test_update.UpdateTests.setUp
 tearDown=test_update.UpdateTests.tearDown
 row=test_update.UpdateTests.row
 change=test_update.UpdateTests.change
 def test_delete_only_selected_batch_and_undo(self):
  self.change('add',rows=[self.row('',qty=3)])
  self.change('import',rows=[self.row('A01'),self.row('A02')],filename='a.xlsx')
  a=self.s['batches'][0]['id']
  self.change('import',rows=[self.row('B01')],filename='b.xlsx')
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),6)
  r=self.change('deleteBatch',batchId=a)
  self.assertEqual(r['removed'],2)
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),4)
  self.assertEqual(len(self.s['batches']),1)
  with self.assertRaises(ValueError):self.change('deleteBatch',batchId=a)
  self.s=self.store.undo({'id':self.s['id'],'rev':self.s['rev']})
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),6)
  self.assertEqual(len(self.s['batches']),2)
 def test_locked_batch_cannot_be_deleted(self):
  self.change('import',rows=[self.row('A01')],filename='a.xlsx')
  batch=self.s['batches'][0]['id'];self.change('lock')
  with self.assertRaises(ValueError):self.change('deleteBatch',batchId=batch)
