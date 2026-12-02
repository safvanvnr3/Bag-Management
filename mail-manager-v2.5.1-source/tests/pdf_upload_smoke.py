"""Developer integration check with supplied PDFs; never touches live duty data.

Usage: python tests/pdf_upload_smoke.py path/to/first.pdf path/to/second.pdf
Requires Node for the bundled browser JavaScript, plus Python's standard library.
"""
import collections,json,queue,subprocess,sys,tempfile,threading,urllib.request,zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from core import Store

def workbook_rows(data):
 with zipfile.ZipFile(data) as z:
  sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
 ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
 return [[int(c.find('s:v',ns).text) if c.get('t')!='inlineStr' else ''.join(c.find('s:is',ns).itertext()) for c in r] for r in sheet.findall('s:sheetData/s:row',ns)]

def run(files):
 with tempfile.TemporaryDirectory() as td:
  p=subprocess.Popen([sys.executable,str(root/'server.py'),'--no-browser','--data-dir',td],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   q=queue.Queue();threading.Thread(target=lambda:q.put(p.stdout.readline()),daemon=True).start()
   url=q.get(timeout=10).strip();assert url.startswith('http://127.0.0.1:')
   def api(action,**kwargs):
    req=urllib.request.Request(url+'api',data=json.dumps({'action':action,**kwargs}).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=30) as r:return json.load(r)
   initial=api('state');assert initial['version']=='2.0.16';s=initial['state']
   with urllib.request.urlopen(url+'pdf-excel.js') as r:assert r.read()==(root/'web/pdf-excel.js').read_bytes()
   def change(op,**kwargs):
    nonlocal s
    result=api('mutate',op=op,id=s['id'],rev=s['rev'],**kwargs);s=result['state'];return result
   baseline=[{'scope':'mms','office':'o1','type':'t11','closed':'Existing PH','number':number,'qty':qty} for number,qty in [('',3),('EXISTING-OFFLINE-BAG',1)]]
   change('add',rows=baseline)
   out=Path(td)/'converted'
   read=subprocess.run(['node',str(root/'tests/pdf_upload_read.cjs'),str(out),*map(str,files)],input=json.dumps(s),text=True,capture_output=True,check=True)
   result=json.loads(read.stdout);all_rows=[row for batch in result['converted'] for row in batch['rows']]
   unique={row['number'].upper():row for row in all_rows}
   headings=['SrNo','Bag Number','Bag Type','Closed By','Closed To']
   for batch in result['converted']:
    assert workbook_rows(out/batch['xlsx'])==[headings,*batch['excelRows']]
   assert workbook_rows(out/'combined.xlsx')==[headings,*result['combined']]
   with zipfile.ZipFile(out/'separate.zip') as z:
    assert len(z.namelist())==len(result['converted']) and z.testzip() is None
    for batch in result['converted']:assert z.read(batch['xlsx'])==(out/batch['xlsx']).read_bytes()
   for batch in result['converted']:
    change('import',rows=batch['rows'],filename=batch['file'],skipDuplicates=True)
   assert sum(b['qty'] for b in s['bags'])==len(unique)+4
   numbered={b['number'].upper():b for b in s['bags'] if b['number']}
   for number,row in unique.items():
    assert all(numbered[number][field]==row[field] for field in ['office','type','closed','qty'])
   assert change('import',rows=all_rows,filename='repeat.pdf',skipDuplicates=True)['added']==0
   assert sum(b['qty'] for b in s['bags'])==len(unique)+4
   numbered_set=s['id']
   s=api('new',source=s['id'],name='PDF COUNTS TEST')
   change('add',rows=[dict(baseline[0],qty=5)])
   assert change('import',rows=all_rows,filename='quantity-only.pdf',quantitiesOnly=True,skipDuplicates=True)['added']==len(unique)
   assert sum(b['qty'] for b in s['bags'])==len(unique)+5 and not any(b['number'] for b in s['bags'])
   expected=collections.Counter((r['office'],r['type'],r['closed']) for r in unique.values())
   saved=collections.Counter()
   for b in s['bags']:
    if b.get('importKeys'):saved[(b['office'],b['type'],b['closed'])]+=b['qty']
   assert saved==expected
   assert change('import',rows=all_rows,filename='numbered-after-counts.pdf',skipDuplicates=True)['added']==0
   counts_set=s['id']
   api('exit');assert p.wait(timeout=10)==0
   reopened=Store(td)
   assert sum(b['qty'] for b in reopened.get(numbered_set)['bags'])==len(unique)+4
   assert sum(b['qty'] for b in reopened.get(counts_set)['bags'])==len(unique)+5
   reopened.db.close()
   assert not (Path(td)/'errors.log').exists()
   for batch in result['converted']:print(batch['file']+': '+str(len(batch['rows']))+' rows; Bag entry review and Excel verified.')
   print('PASS: '+str(len(all_rows))+' PDF rows / '+str(len(unique))+' unique bags. Numbered and quantity-only saves, office grouping, existing entries, repeat uploads, database reopen, individual/combined Excel and separate ZIP.')
  finally:
   if p.poll() is None:p.terminate();p.wait(timeout=10)

if __name__=='__main__':
 if len(sys.argv)<2:raise SystemExit('Supply one or more original text Regular Mail List PDF paths.')
 run([Path(name).resolve() for name in sys.argv[1:]])
