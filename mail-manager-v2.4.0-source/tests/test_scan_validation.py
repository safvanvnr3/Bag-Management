import tempfile,unittest,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store

class ScanValidation(unittest.TestCase):
 def test_invalid_scans_never_enter_queue_or_change_bag_counts(self):
  with tempfile.TemporaryDirectory() as folder:
   d=Store(folder);state=d.get();before=d.backup()
   try:
    for number in ['AB1234567890','ABCD1234567890','ABC123456789','ABC12345678901','ABC12345A7890','ABß1234567890']:
     row=dict(scope='mms',office='o1',type='t11',closed='Origin',number=number,qty=1)
     with self.assertRaisesRegex(ValueError,'3 English letters'):d.queue_action(dict(operation='enqueue',item=dict(qid='scan-test',sid=state['id'],row=row)))
     self.assertEqual(d.queue_action({}),[]);self.assertEqual(d.backup(),before)
    row=dict(scope='mms',office='o1',type='t11',closed='Origin',number='ABC1234567890',qty=1)
    d.queue_action(dict(operation='enqueue',item=dict(qid='valid-scan',sid=state['id'],row=row)))
    self.assertEqual(len(d.queue_action({})),1)
   finally:d.db.close()
