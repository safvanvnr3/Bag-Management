import base64, json, os, queue, shutil, sqlite3, subprocess, sys, tempfile, threading, unittest, urllib.request
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from core import Store, VERSION
from launcher import local_url

class LauncherTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.base=Path(self.tmp.name);self.data=self.base/'data';self.processes=[];self.urls=[]
  store=Store(self.data);store.auth.setup_admin({'emp_id':'ADM1','name':'Admin','password':'secret123'});s=store.get();self.jars={}
  self.row={'scope':'mms','office':'o1','type':'t11','closed':'Origin','number':'ABC1234567890','qty':1}
  s=store.mutate({'op':'add','id':s['id'],'rev':s['rev'],'rows':[self.row]})['state']
  store.theme('dark')
  store.save_print({'id':s['id'],'scope':'mms:r1','fingerprint':store.fingerprint(s,'mms:r1'),'name':'saved.pdf','data':base64.b64encode(b'%PDF-1.7\n%%EOF').decode()})
  self.expected=store.backup()['sets'];self.sid=s['id'];store.db.close()
 def tearDown(self):
  for url in self.urls:
   try:self.api(url,'exit')
   except Exception:pass
  for p in self.processes:
   try:p.wait(timeout=3)
   except subprocess.TimeoutExpired:p.terminate();p.wait(timeout=3)
   p.stdout.close();p.stderr.close()
  self.tmp.cleanup()
 def api(self,url,action,**kw):
  # v2.3.0: every API call needs a login session (cookie). Older test packages simply ignore it.
  if url not in self.jars:
   self.jars[url]=urllib.request.build_opener(urllib.request.HTTPCookieProcessor())
   try:self.jars[url].open(urllib.request.Request(url+'api',data=json.dumps({'action':'login','emp_id':'ADM1','password':'secret123'}).encode(),headers={'Content-Type':'application/json'}),timeout=3).read()
   except Exception:pass
  req=urllib.request.Request(url+'api',data=json.dumps({'action':action,**kw}).encode(),headers={'Content-Type':'application/json'})
  with self.jars[url].open(req,timeout=3) as r:return json.load(r)
 def package(self,version):
  folder=self.base/('app-'+version);folder.mkdir()
  for name in ('server.py','launcher.py','core.py','sorter_store.py','auth.py','guard.py','dr_store.py','seed.json'):shutil.copyfile(ROOT/name,folder/name)
  core=folder/'core.py';core.write_text(core.read_text().replace("VERSION='"+VERSION+"'","VERSION='"+version+"'"))
  return folder
 def start(self,folder=ROOT,*extra):
  p=subprocess.Popen([sys.executable,str(folder/'server.py'),'--no-browser','--data-dir',str(self.data),*extra],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
  self.processes.append(p);q=queue.Queue();threading.Thread(target=lambda:q.put(p.stdout.readline()),daemon=True).start()
  url=q.get(timeout=20).strip()
  if not url.startswith('http://127.0.0.1:'):
   p.wait(timeout=5);self.fail('Server did not start: '+p.stderr.read())
  self.urls.append(url);return p,url
 def failed_start(self,*extra):
  return subprocess.run([sys.executable,str(ROOT/'server.py'),'--no-browser','--data-dir',str(self.data),*extra],capture_output=True,text=True,timeout=20)
 def test_local_address_rejects_remote_redirect_targets_and_credentials(self):
  self.assertEqual(local_url('http://127.0.0.1:12345/abc_DEF-12/'),'http://127.0.0.1:12345/abc_DEF-12/')
  for value in ['https://127.0.0.1:123/abc/','http://127.0.0.1.evil:123/abc/','http://127.0.0.1:123@evil/abc/','http://user@127.0.0.1:123/abc/','http://127.0.0.1:123/a/?x=1','http://127.0.0.1:123/../','http://127.0.0.1/abc/']:
   with self.assertRaises(ValueError):local_url(value)
 def test_old_version_handover_keeps_sets_pdfs_theme_and_recovery(self):
  old,url=self.start(self.package('2.0.17'))
  self.assertEqual(self.api(url,'state')['version'],'2.0.17')
  new,newurl=self.start(ROOT,'--replace-running')
  self.assertEqual(old.wait(timeout=3),0);self.assertNotEqual(url,newurl)
  self.assertEqual(self.api(newurl,'state')['version'],VERSION)
  self.assertEqual(self.api(newurl,'backup')['sets'],self.expected)
  self.assertEqual(self.api(newurl,'theme')['theme'],'dark')
  copies=list((self.data/'recovery').glob('*before-update*.sqlite'));self.assertEqual(len(copies),1)
  db=sqlite3.connect(copies[0]);self.assertEqual(db.execute('PRAGMA quick_check').fetchone()[0],'ok')
  self.assertEqual(db.execute('SELECT number FROM bags').fetchone()[0],'ABC1234567890')
  self.assertEqual(db.execute('SELECT COUNT(*) FROM prints').fetchone()[0],1);db.close()
 def test_same_version_reuses_live_instance(self):
  first,url=self.start();second,other=self.start()
  self.assertEqual(second.wait(timeout=3),0);self.assertEqual(other,url);self.assertIsNone(first.poll())
 def test_older_package_does_not_downgrade_running_newer_version(self):
  first,url=self.start(self.package('9.0.0'));second,other=self.start(ROOT,'--replace-running')
  self.assertEqual(second.wait(timeout=3),0);self.assertEqual(other,url)
  self.assertEqual(self.api(url,'state')['version'],'9.0.0');self.assertIsNone(first.poll())
 def test_no_silent_switch_without_consent(self):
  old,url=self.start(self.package('2.0.17'));result=self.failed_start()
  self.assertNotEqual(result.returncode,0);self.assertIn('2.0.17 is still running',result.stderr)
  self.assertIsNone(old.poll());self.assertEqual(self.api(url,'backup')['sets'],self.expected)
 def test_pending_scans_block_shutdown_and_remain_saved(self):
  old,url=self.start(self.package('2.0.17'))
  item={'qid':'pending-scan','sid':self.sid,'row':{**self.row,'number':'ABC1234567891'}}
  self.api(url,'queue',operation='enqueue',item=item);result=self.failed_start('--replace-running')
  self.assertNotEqual(result.returncode,0);self.assertIn('pending or failed scans',result.stderr)
  self.assertIsNone(old.poll());self.assertEqual(self.api(url,'queue')[0]['qid'],'pending-scan')
  self.assertEqual(self.api(url,'backup')['sets'],self.expected)
 def test_stale_running_file_can_start_without_losing_data(self):
  (self.data/'running.json').write_text(json.dumps({'url':'http://127.0.0.1:1/expired/','pid':123}))
  p,url=self.start();self.assertEqual(self.api(url,'backup')['sets'],self.expected)

if __name__=='__main__':unittest.main()
