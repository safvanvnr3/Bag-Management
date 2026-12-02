import base64, tempfile, unittest, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store, print_layout
class FormatTests(unittest.TestCase):
 def test_formats_have_independent_current_history_and_survive_restore(self):
  with tempfile.TemporaryDirectory() as d:
   db=Store(d)
   try:
    s=db.get();s=db.mutate({'id':s['id'],'rev':s['rev'],'op':'add','rows':[{'scope':'mms','office':'o1','type':'t11','closed':'Origin','number':'ABC0000000001','qty':1}]})['state']
    scope='mms:r1';fp=db.fingerprint(s,scope)
    ids={}
    for fmt in ['existing','regular']:
     for time in [False,True]:
      ids[(fmt,time)]=db.save_print({'id':s['id'],'scope':scope,'fingerprint':fp,'name':fmt+'.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode(),'pdfFormat':fmt,'addTime':time})['id']
    for fmt,time in ids:
     self.assertEqual([p['id'] for p in db.prints(s['id'],time,fmt) if p['current']],[ids[(fmt,time)]])
    restored=db.restore(db.backup())['state']
    self.assertEqual(len(db.prints(restored['id'])),4)
    for fmt,time in ids:self.assertEqual(sum(p['current'] for p in db.prints(restored['id'],time,fmt)),1)
    s=db.mutate({'id':s['id'],'rev':s['rev'],'op':'add','rows':[{'scope':'mms','office':'o1','type':'t11','closed':'Origin','number':'','qty':2}]})['state']
    for fmt in ['existing','regular']:self.assertFalse(any(p['current'] for p in db.prints(s['id'],False,fmt)))
   finally:db.db.close()
 def test_invalid_format_rejected_and_handover_uses_existing_layout(self):
  with self.assertRaises(ValueError):print_layout('mms:r1',False,'bad')
  with self.assertRaises(ValueError):print_layout('mms:r1',1,'regular')
  self.assertEqual(print_layout('ICH',True,'regular'),print_layout('ICH',True,'existing'))
  self.assertEqual(print_layout('mms:r1'), 'mail-list-v3')
