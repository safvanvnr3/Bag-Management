import base64,copy,json,sys,tempfile,time,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import Store

class StoreTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.db=Store(self.temp.name);self.s=self.db.get();self.o=self.s['offices'][0]['id'];self.t=self.s['types'][0]['id']
 def tearDown(self):self.db.db.close();self.temp.cleanup()
 def row(self,n='',qty=1,**kw):return {'scope':'mms','office':self.o,'type':self.t,'closed':'Kozhikode PH','number':n,'qty':qty,**kw}
 def change(self,op,**kw):
  out=self.db.mutate({'op':op,'id':self.s['id'],'rev':self.s['rev'],**kw});self.s=out['state'];return out
 def test_manual_and_numbered_combine(self):
  self.change('add',rows=[self.row(qty=3),*[self.row('B'+str(i)) for i in range(7)]])
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),10)
  self.change('table',scope='mms',closed='Kozhikode PH',replace=True,cells=[{'office':self.o,'type':self.t,'qty':5}])
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),12);self.assertEqual(len([b for b in self.s['bags'] if b['number']]),7)
 def test_duplicate_is_atomic_and_case_insensitive(self):
  self.change('add',rows=[self.row('BX1')]);rev=self.s['rev']
  with self.assertRaises(ValueError):self.change('add',rows=[self.row('BX2'),self.row('bx1',scope='2A')])
  self.assertEqual(len(self.db.get()['bags']),1);self.assertEqual(self.db.get()['rev'],rev)
  out=self.change('import',rows=[self.row('bx1'),self.row('BX2')],filename='arrival.xlsx',skipDuplicates=True)
  self.assertEqual((out['added'],out['skipped']),(1,1))
 def test_edit_and_split_keep_total(self):
  self.change('add',rows=[self.row(qty=10),self.row('N1')]);b=self.s['bags'][0];tid=self.s['types'][1]['id']
  self.change('split',record=b['id'],qty=3,patch={'type':tid})
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),11)
  self.change('edit',ids=[b['id'] for b in self.s['bags']],patch={'closed':'Tirur RMS L2U'})
  self.assertTrue(all(b['closed']=='Tirur RMS L2U' for b in self.s['bags']))
  self.s=self.db.undo({'id':self.s['id'],'rev':self.s['rev']});self.assertTrue(all(b['closed']=='Kozhikode PH' for b in self.s['bags']))
 def test_lock_stale_and_blank_new_set(self):
  self.change('add',rows=[self.row('A1')]);oldrev=self.s['rev'];self.change('lock')
  with self.assertRaises(ValueError):self.change('add',rows=[self.row('A2')])
  with self.assertRaises(ValueError):self.db.mutate({'op':'unlock','id':self.s['id'],'rev':oldrev})
  self.change('unlock');n=self.db.new_set({'source':self.s['id'],'date':'2026-10-29','name':'SET 2B'})
  self.assertEqual(n['bags'],[]);self.assertEqual(n['offices'],self.s['offices'])
 def test_ml_bags_not_multiplied(self):
  self.change('add',rows=[self.row(qty=4,scope='2A')]);self.change('ml',scope='2A',from_office='Tirur RMS',to_office='ICH Tirur/2B',mls=2,bags=6)
  self.assertEqual(sum(b['qty'] for b in self.s['bags'])+sum(m['bags'] for m in self.s['mls']),10)
 def test_legacy_restore_and_variants(self):
  old={'version':1,'active':'old','sessions':[{'id':'old','date':'2026-10-24','set':'SET 2B','dispatch':'Tirur RMS L2U',**{k:copy.deepcopy(self.s[k]) for k in ('routes','offices','types')},'entries':{self.o:{self.t:3}},'bagNumbers':{self.o:{self.t:['ABC1','ABC2']}},'nextSet':{'ICH':{'entries':{},'bagNumbers':{},'mailLists':[{'id':'ml1','from':'Tirur RMS','to':'ICH Tirur/2B','mls':1,'bags':6}]}}}]}
  old['sessions'][0]['types'].append({'id':'variant','code':'PL-2','label':'PL','closed':'Other Closing Office','fromBaseId':self.t})
  old['sessions'][0]['entries'][self.o]['variant']=2
  result=self.db.restore(old);s=result['state'];self.assertEqual(sum(b['qty'] for b in s['bags']),5);self.assertEqual(s['mls'][0]['bags'],6);self.assertEqual(len(self.db.list_sets()),2)
  self.assertFalse(any(t['id']=='variant' for t in s['types']));self.assertTrue(any(b['type']==self.t and b['closed']=='Other Closing Office' and b['qty']==2 for b in s['bags']))
 def test_bad_restore_rolls_back_every_set(self):
  b=self.db.backup();b['sets'].append(copy.deepcopy(b['sets'][0]));b['sets'][1]['bags']=[self.row('!')|{'id':'x','office':'wrong'}]
  with self.assertRaises(ValueError):self.db.restore(b)
  self.assertEqual(len(self.db.list_sets()),1)
 def test_pdf_stale_restored_fingerprint(self):
  self.change('add',rows=[self.row('A1')]);key='mms:'+self.s['offices'][0]['routeId'];fp=self.db.fingerprint(self.s,key)
  self.db.save_print({'id':self.s['id'],'scope':key,'fingerprint':fp,'name':'test.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()})
  restored=self.db.restore(self.db.backup())['state'];self.assertTrue(self.db.prints(restored['id'])[0]['current'])
  self.change('add',rows=[self.row(qty=1)]);self.assertFalse(self.db.prints(self.s['id'])[0]['current'])
 def test_recovery_search_trash(self):
  self.change('add',rows=[self.row('FINDME')]);self.assertEqual(len(self.db.search('findme')),1);self.change('lock')
  copies=self.db.recovery_list();self.assertTrue(copies);self.assertEqual(self.db.recover(copies[0]['name'])['count'],1)
  old=self.s['id'];r=self.db.mutate({'id':old,'rev':self.s['rev'],'op':'trash'});self.assertTrue(next(s for s in self.db.list_sets() if s['id']==old)['deleted'])
  # v2.3.0 one Set per date: the recovered copy has the same date, so restore is refused until it is removed.
  with self.assertRaisesRegex(ValueError,'Only one Set'):self.db.untrash(old)
  copy_=r['state'];self.db.mutate({'id':copy_['id'],'rev':copy_['rev'],'op':'setup','date':'2020-01-01','name':copy_['name'],'dispatch':copy_['dispatch']})
  s=self.db.untrash(old);self.assertEqual(len(s['bags']),1)
 def test_oldest_recovery_is_safe_during_restore(self):
  self.change('add',rows=[self.row('RECOVER')])
  for i in range(5):self.db.recovery('copy')
  oldest=self.db.recovery_list()[-1]['name'];self.assertEqual(self.db.recover(oldest)['count'],1);self.assertLessEqual(len(self.db.recovery_list()),5)
 def test_invalid_pdf_backup_rolls_back(self):
  b=self.db.backup();bad=copy.deepcopy(b['sets'][0]);bad['prints']=[{'data':base64.b64encode(b'not PDF').decode(),'name':'wrong.pdf','scope':'mms:r1','fingerprint':'x','created':'2026-10-28'}];b['sets'].append(bad)
  with self.assertRaises(ValueError):self.db.restore(b)
  self.assertEqual(len(self.db.list_sets()),1)
 def test_change_office_mms_updates_bag_route_and_pdf_stale(self):
  self.change('add',rows=[self.row('REMAP1'),self.row(qty=3)])
  oldroute=self.s['offices'][0]['routeId'];newroute=self.s['routes'][1]['id']
  self.assertNotEqual(oldroute,newroute)
  original=self.s['id'];oldfp=self.db.fingerprint(self.s,'mms:'+oldroute)
  other=self.db.new_set({'source':original,'date':'2026-10-30','name':'OTHER'})
  self.db.activate(original)
  cfg=self.db.config(self.s);cfg['offices'][0]['routeId']=newroute
  self.change('masters',config=cfg)
  self.assertEqual(sum(b['qty'] for b in self.s['bags']),4)
  self.assertEqual(self.s['offices'][0]['routeId'],newroute)
  self.assertNotEqual(oldfp,self.db.fingerprint(self.s,'mms:'+oldroute))
  self.assertEqual(other['offices'][0]['routeId'],oldroute)
  self.assertEqual(self.db.get(other['id'])['offices'][0]['routeId'],oldroute)
  self.s=self.db.undo({'id':self.s['id'],'rev':self.s['rev']})
  self.assertEqual(self.s['offices'][0]['routeId'],oldroute)
 def test_add_handover_destination_and_restore(self):
  cfg=self.db.config(self.s);cfg['destinations']['custom-branch']='New Section /2C'
  self.change('masters',config=cfg)
  self.change('ml',scope='custom-branch',from_office='Tirur RMS',to_office='New Section /2C',mls=2,bags=7)
  self.assertEqual(self.s['mls'][0]['bags'],7)
  restored=self.db.restore(self.db.backup())['state']
  self.assertEqual(restored['destinations']['custom-branch'],'New Section /2C')
  self.assertEqual(restored['mls'][0]['bags'],7)
 def test_two_thousand_bags_and_reopen(self):
  start=time.perf_counter();self.change('import',rows=[self.row('SCAN'+str(i)) for i in range(2000)],filename='2000 bags.xlsx');duration=time.perf_counter()-start
  self.assertEqual(len(self.s['bags']),2000);print('\n2000 bag import: %.3f seconds (Linux test host)'%duration)
  self.db.db.close();self.db=Store(self.temp.name);self.assertEqual(len(self.db.get()['bags']),2000);self.assertEqual(len(self.db.search('SCAN1999')),1)
if __name__=='__main__':unittest.main(verbosity=2)
