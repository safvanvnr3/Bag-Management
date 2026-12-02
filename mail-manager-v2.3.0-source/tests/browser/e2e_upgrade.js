// Create data with the untouched v2.1.0 app, exit it, open the same data folder with v2.2.0 in Chromium.
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path');
const [oldDir,newDir,samples,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
(async()=>{
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'mm-up-'));const browser=await chromium.launch();
  let {url,proc}=await start(oldDir,data);let page=await browser.newPage();await page.goto(url);await page.waitForSelector('nav button');
  const api=(a,p={})=>page.evaluate(([a,q])=>api(a,q),[a,p]);
  let s=(await api('state')).state;const mut=async(op,p)=>{s=(await api('mutate',{op,id:s.id,rev:s.rev,...p})).state;};
  await mut('add',{rows:[{scope:'mms',office:'o1',type:'t11',closed:'Kozhikode PH',number:'OLD1234567890',qty:1},{scope:'2A',office:'o3',type:'t11',closed:'Kozhikode PH',number:'OLD1234567891',qty:1},{scope:'2A',office:'o3',type:'t11',closed:'Kozhikode PH',number:'',qty:2}]});
  await mut('ml',{scope:'2A',from_office:'Tirur RMS L2U',to_office:'MA Tirur RMS/2A',mls:2,bags:5});
  const ex=JSON.parse(JSON.stringify(s.extras||{}));ex.templates=[{id:'tplold1',scope:'2A',from_office:'Tirur RMS L2U',to_office:'MA Tirur RMS/2A',mls:2}];ex.mlNotes=[{id:s.mls[0].id,note:'Old note'}];await mut('extras',{extras:ex});
  await api('theme',{value:'postal'});
  // Save a handover PDF and an MMS PDF in the old app's history (bytes only matter for retention)
  const pdf=btoa('%PDF-1.7\n%%EOF');
  for(const scope of ['2A','mms:r1']){const snap=await api('print-data',{id:s.id,scope});await api('save-print',{id:s.id,scope,fingerprint:snap.fingerprint,name:'old_'+scope.replace(':','_')+'.pdf',data:pdf});}
  await page.click('nav button[data-page="sorter"]');await page.setInputFiles('#sorterFilesInput',[samples+'/BagReceive_Sample_A.xlsx']);await page.waitForFunction(()=>/Saved \d+ source rows/.test(document.querySelector('#notice').textContent));
  const before=s;check('Old app version shown',/v2\.[12]\.0/.test(await page.textContent('#appVersion')),await page.textContent('#appVersion'));
  await api('exit');await new Promise(r=>proc.on('exit',r));await page.close();
  ({url,proc}=await start(newDir,data));page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await start.open(page,url);
  check('New window shows Offline • v2.3.0',/Offline • v2\.3\.0/.test(await page.textContent('#appVersion')));
  check('Recovery copy taken before the v2.3.0 migration',fs.readdirSync(data+'/recovery').some(f=>f.includes('before-v2-3-0')));
  check('Theme retained',(await page.getAttribute('html','data-theme'))==='postal');
  s=(await api('state')).state;
  check('Same set, bags, MLs and notes retained; owner = first admin',s.id===before.id&&s.owner==='ADM001'&&!s.readOnly&&JSON.stringify(s.bags.map(b=>[b.number,b.qty]))===JSON.stringify(before.bags.map(b=>[b.number,b.qty]))&&s.mls.length===1&&s.extras.mlNotes[0].note==='Old note');
  const hist=await api('prints',{id:s.id});
  check('Old PDFs retained (shown as older layout; regenerate for the v2.3.0 style)',hist.length===2&&hist.every(h=>!h.current));
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('tr[data-row^="ml|"]');
  const row=await page.$eval('tr[data-row^="ml|"]',t=>[t.cells[0].textContent,t.cells[1].textContent,...[...t.querySelectorAll('input')].map(i=>i.value)].join('|'));
  check('Old regular ML template shows as a Default ML Entry with its saved count',row==='Tirur RMS L2U|MA Tirur RMS/2A|2|5|Old note',row);
  check('Old loose bags counted',(await page.textContent('[data-stat="loose"]'))==='3'&&(await page.textContent('[data-stat="total"]'))==='8');
  await page.click('nav button[data-page="sorter"]');await page.waitForSelector('.sorter-stats');
  check('Old sorter batch retained',(await page.textContent('.sorter-stats strong'))==='5');
  check('No browser errors',!errors.length,errors.join('|'));
  check('No server error log',!fs.existsSync(data+'/errors.log'));
  fs.writeFileSync(outDir+'/e2e_upgrade_results.json',JSON.stringify(results,null,1));
  await browser.close();proc.kill();const f=results.filter(r=>!r.pass);console.log(`\n${results.length-f.length}/${results.length} passed`);process.exitCode=f.length?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
