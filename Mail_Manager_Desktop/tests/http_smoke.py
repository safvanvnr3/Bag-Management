"""Exercise the packaged local server using temporary data, never a live duty DB."""
import base64,re,io,json,queue,subprocess,sys,tempfile,threading,urllib.error,urllib.request,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]

def run(output):
 with tempfile.TemporaryDirectory() as td:
  p=subprocess.Popen([sys.executable,str(root/'server.py'),'--no-browser','--data-dir',td],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   q=queue.Queue();threading.Thread(target=lambda:q.put(p.stdout.readline()),daemon=True).start()
   url=q.get(timeout=10).strip();assert url.startswith('http://127.0.0.1:')
   def api(action,**kw):
    req=urllib.request.Request(url+'api',data=json.dumps({'action':action,**kw}).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=20) as r:return json.load(r)
   # v2.3.0: nothing is available before login; then create the first admin (cookie session for all requests).
   for target in ('state',):
    try:api(target);raise AssertionError('API answered without login')
    except urllib.error.HTTPError as e:assert e.code==401
   try:urllib.request.urlopen(url+'backup.zip',timeout=5);raise AssertionError('backup without login')
   except urllib.error.HTTPError as e:assert e.code==401
   urllib.request.install_opener(urllib.request.build_opener(urllib.request.HTTPCookieProcessor()))
   assert api('setup-admin',emp_id='ADM001',name='Admin',password='secret123')['user']['role']=='admin'
   result=api('state');assert result['version']==re.search(r"VERSION='([^']+)'",(Path(__file__).resolve().parents[1]/'core.py').read_text()).group(1);s=result['state'];assert s['owner']==''
   for f in ['index.html','app.js','sha256.js','bag-rules.js','aesthetic.css','theme.js','pdf-worker.js','pdf.js']:
    with urllib.request.urlopen(url+f,timeout=5) as r:assert r.status==200 and r.read()
   with urllib.request.urlopen(url+'index.html',timeout=5) as r:
    html=r.read().decode();assert 'Offline • v'+result['version'] in html and '{{APP_VERSION}}' not in html
   assert api('theme',value='postal')['theme']=='postal'
   with urllib.request.urlopen(url,timeout=5) as r:assert 'data-theme="postal"' in r.read().decode()
   assert 'Offline Typed Office' in api('remember-from',name='Offline Typed Office')
   rows=[{'scope':'mms','office':o,'type':t,'closed':'Sample Centre','number':n,'qty':1} for o,t,n in [('o1','t18','OFFLINE001'),('o1','t18','OFFLINE002'),('o2','t11','OFFLINE003')]]
   result=api('mutate',op='import',id=s['id'],rev=s['rev'],rows=rows,filename='test.xlsx',quantitiesOnly=True,skipDuplicates=True);s=result['state']
   assert result['added']==3 and sum(b['qty'] for b in s['bags'])==3 and not any(b['number'] for b in s['bags'])
   result=api('mutate',op='import',id=s['id'],rev=s['rev'],rows=rows,filename='repeat.xlsx',skipDuplicates=True);s=result['state'];assert result['added']==0
   snapshot=api('print-data',id=s['id'],scope='mms:r1')
   subprocess.run(['node',str(root/'tests/pdf_smoke.cjs'),str(output)],input=json.dumps({'state':snapshot['state'],'rows':rows}),text=True,check=True,capture_output=True)
   pdf=output.read_bytes();saved=api('save-print',id=s['id'],scope='mms:r1',fingerprint=snapshot['fingerprint'],name='offline.pdf',data=base64.b64encode(pdf).decode())
   assert api('prints',id=s['id'])[0]['current']
   with urllib.request.urlopen(url+'pdf/'+saved['id']) as r:assert r.read()==pdf
   with urllib.request.urlopen(url+'backup.zip') as r:backup=r.read()
   with zipfile.ZipFile(io.BytesIO(backup)) as z:assert set(z.namelist())=={'manifest.json','mail-manager.sqlite'}
   req=urllib.request.Request(url+'restore-file',data=backup,headers={'Content-Type':'application/zip'})
   with urllib.request.urlopen(req,timeout=20) as r:restored=json.load(r)
   assert restored['count']==1 and api('prints',id=restored['state']['id'])[0]['current']
   assert 'Offline Typed Office' in api('from-offices')
   assert api('mutate',op='import',id=restored['state']['id'],rev=restored['state']['rev'],rows=rows,skipDuplicates=True)['added']==0
   exported=api('backup');assert 'Offline Typed Office' in exported['fromOffices']
   assert api('restore',data=exported)['count']==2
   try:
    urllib.request.urlopen(urllib.request.Request(url+'api',data=b'{"action":"state"}',headers={'Content-Type':'application/json','Origin':'https://untrusted.invalid'}))
    raise AssertionError('Foreign origin was not rejected')
   except urllib.error.HTTPError as e:assert e.code==403
   api('exit');assert p.wait(timeout=10)==0
   assert not (Path(td)/'errors.log').exists()
   print('PASS local HTTP API, quantity-only import, duplicate prevention, From memory, PDF generation/save/download, full ZIP + JSON restore and localhost origin protection.')
  finally:
   if p.poll() is None:p.terminate();p.wait(timeout=10)

if __name__=='__main__':
 if len(sys.argv)>1:
  out=Path(sys.argv[1]);out.parent.mkdir(parents=True,exist_ok=True);run(out)
 else:
  with tempfile.TemporaryDirectory() as td:run(Path(td)/'cover.pdf')
