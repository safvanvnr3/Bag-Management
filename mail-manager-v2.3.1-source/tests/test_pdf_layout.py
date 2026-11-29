import base64, tempfile, unittest, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store, PDF_LAYOUT_VERSION, HANDOVER_LAYOUT_VERSION
class LayoutTests(unittest.TestCase):
 def test_legacy_history_retained_and_new_layout_survives_restore(self):
  with tempfile.TemporaryDirectory() as td:
   db=Store(td)
   try:
    s=db.get();row={'scope':'mms','office':'o1','type':'t11','closed':'Origin','number':'TEST001','qty':1}
    s=db.mutate({'id':s['id'],'rev':s['rev'],'op':'add','rows':[row]})['state']
    for scope in ['mms:r1','ICH']:
     data=base64.b64encode(b'%PDF-1.7\n%%EOF').decode()
     p={'id':s['id'],'scope':scope,'fingerprint':db.fingerprint(s,scope),'name':'history.pdf','data':data}
     for marker in ['', 'blood-cover-v1','office-notes-v1','covering-notes-v1','helvetica-12-v1']:
      pid=db.save_print(p)['id']
      with db.db:db.db.execute('UPDATE prints SET layoutVersion=? WHERE id=?',(marker,pid))
     self.assertTrue(all(not x['current'] for x in db.prints(s['id'])))
     db.save_print(p)
     self.assertEqual(sum(x['current'] for x in db.prints(s['id'])),1)
     # Next scope's check considers that scope only.
     if scope=='mms:r1':
      with db.db:db.db.execute("UPDATE prints SET layoutVersion='' WHERE set_id=?",(s['id'],))
    restored=db.restore(db.backup())['state'];history=db.prints(restored['id'])
    self.assertEqual(len(history),12);self.assertEqual(sum(x['current'] for x in history),1)
    self.assertEqual(next(x for x in history if x['current'])['layoutVersion'],HANDOVER_LAYOUT_VERSION)  # ICH handover: v2.2.0 layout
    self.assertEqual(restored['bags'][0]['number'],'TEST001')
   finally:db.db.close()

 def test_time_choice_history_restore_and_data_preserved(self):
  with tempfile.TemporaryDirectory() as td:
   db=Store(td)
   try:
    s=db.get();s=db.mutate({'id':s['id'],'rev':s['rev'],'op':'add','rows':[{'scope':'mms','office':'o1','type':'t11','closed':'Origin','number':'abc1234567890','qty':1}]})['state']
    original=s['bags'][0]['number']
    p={'id':s['id'],'scope':'mms:r1','fingerprint':db.fingerprint(s,'mms:r1'),'name':'test.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()}
    off=db.save_print(p)['id'];on=db.save_print({**p,'addTime':True})['id']
    self.assertEqual({x['id']:x['current'] for x in db.prints(s['id'])},{off:True,on:False})
    self.assertEqual({x['id']:x['current'] for x in db.prints(s['id'],True)},{off:False,on:True})
    with self.assertRaises(ValueError):db.save_print({**p,'addTime':'yes'})
    with self.assertRaises(ValueError):db.prints(s['id'],'yes')
    restored=db.restore(db.backup())['state']
    self.assertEqual(restored['bags'][0]['number'],original)
    self.assertEqual(sum(x['current'] for x in db.prints(restored['id'],True)),1)
    self.assertEqual(sum(x['current'] for x in db.prints(restored['id'],False)),1)
   finally:db.db.close()
