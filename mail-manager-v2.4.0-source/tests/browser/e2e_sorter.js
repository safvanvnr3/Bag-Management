// Real Chromium: MMS Bag Sorter import, Copy -> paste into a multiline field, CSV, PDFs, lookup.
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const [appDir,samples,variants,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
const pdfText=f=>execFileSync('pdftotext',['-layout',f,'-'],{encoding:'utf8'});
// Expected values computed independently from the sample definitions and the shipped office master.
const seed=JSON.parse(fs.readFileSync(appDir+'/seed.json'));
const A=[["KDA1234500001","Malappuram HO"],["KDA1234500002","Wandoor SO"],["EKM2234500003","Nilambur SO"],["TCR3234500004","Kuttayi SO"],["TCR3234500005","Tirunavaya SO"]];
const B=[["PKD4234500006","Downhill SO"],["PKD4234500007","Edavanna SO"],["TCR3234500005","Tirunavaya SO"],["CLT5234500008","Paravanna SO"],["CLT5234500009","Irimbiliyam SO"]];
const uniq=new Map([...A,...B]);const rank=n=>seed.offices.findIndex(o=>o.name===n);
const expected=r=>[...uniq].filter(([,o])=>seed.offices[rank(o)].routeId===r).sort((a,b)=>rank(a[1])-rank(b[1])).map(([b])=>b);
(async()=>{
  const browser=await chromium.launch();
  for(const v of fs.readdirSync(variants).sort()){
    const data=fs.mkdtempSync(path.join(os.tmpdir(),'mm-v-'));const {url,proc}=await start(appDir,data);const pg=await browser.newPage();
    await start.open(pg,url);await pg.click('nav button[data-page="sorter"]');await pg.waitForSelector('#sorterAdd');
    await pg.setInputFiles('#sorterFilesInput',[variants+'/'+v+'/BagReceive_A.xlsx',variants+'/'+v+'/BagReceive_B.xlsx']);
    await pg.waitForFunction(()=>/Saved \d+ source rows/.test(document.querySelector('#notice').textContent),null,{timeout:20000});
    const r=await pg.evaluate(()=>({accepted:document.querySelector('.sorter-stats strong').textContent,blocked:!!document.querySelector('#sorterRoot p.warning'),copy:[...document.querySelectorAll('[data-sorter-copy]')].filter(b=>!b.disabled).length}));
    if(v.startsWith('genuine'))check('Variant '+v+' stays in review (exports paused)',r.blocked&&r.copy===0,JSON.stringify(r));
    else check('Variant '+v+' imports, 9 unique, Copy enabled',!r.blocked&&r.copy===2&&r.accepted==='9',JSON.stringify(r));
    await pg.close();proc.kill();
  }
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'mm-s-'));const {url,proc}=await start(appDir,data);
  const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1366,height:900}});await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url).origin});
  const page=await ctx.newPage();globalThis.__p=page;const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await start.open(page,url);await page.click('nav button[data-page="sorter"]');await page.waitForSelector('#sorterAdd');
  await page.setInputFiles('#sorterFilesInput',[samples+'/BagReceive_Sample_A.xlsx',samples+'/BagReceive_Sample_B.xlsx']);
  await page.waitForFunction(()=>/Saved \d+ source rows/.test(document.querySelector('#notice').textContent),null,{timeout:20000});
  const stats=await page.$$eval('.sorter-stats strong',s=>s.map(x=>x.textContent));
  check('Two BagReceive files read: 9 unique, 2 files, 1 duplicate, 0 attention',stats.join()==='9,2,1,0',stats.join());
  check('No review block',!(await page.$('#sorterRoot p.warning')));
  await page.screenshot({path:outDir+'/sorter.png',fullPage:true});
  await page.evaluate(()=>{const t=document.createElement('textarea');t.id='pasteTarget';t.rows=12;t.style.cssText='position:fixed;right:10px;bottom:10px;width:260px;z-index:9999';document.body.append(t);});
  for(const [rid,name] of [['r1','MANIMOOLY'],['r2','VALANCHERY']]){
    await page.fill('#pasteTarget','');
    await page.click(`[data-sorter-copy="${rid}"]`);await page.waitForFunction(n=>document.querySelector('#notice').textContent.includes('copied for '+n),name);
    await page.focus('#pasteTarget');await page.keyboard.press('Control+V');
    const pasted=await page.inputValue('#pasteTarget');fs.writeFileSync(outDir+`/pasted_${name}.txt`,pasted);
    const lines=pasted.split(/\r?\n/);const exp=expected(rid);const other=expected(rid==='r1'?'r2':'r1');
    check(`Copy ${name}: pasted text equals expected bag numbers in order`,JSON.stringify(lines)===JSON.stringify(exp),'pasted='+JSON.stringify(lines)+' expected='+JSON.stringify(exp));
    check(`Copy ${name}: one bag per line; no heading/serial/comma/duplicate/other-MMS bag`,lines.every(l=>/^[A-Z]{3}\d{10}$/.test(l))&&!/,|Bag Number/.test(pasted)&&new Set(lines).size===lines.length&&!lines.some(l=>other.includes(l)));
  }
  await page.evaluate(()=>document.querySelector('#pasteTarget').remove());
  check('Repeated bag TCR3234500005 appears exactly once',fs.readFileSync(outDir+'/pasted_VALANCHERY.txt','utf8').split(/\r?\n/).filter(l=>l==='TCR3234500005').length===1);
  const [csvDl]=await Promise.all([page.waitForEvent('download'),page.click('[data-sorter-csv="r1"]')]);await csvDl.saveAs(outDir+'/MANIMOOLY.csv');
  const csv=fs.readFileSync(outDir+'/MANIMOOLY.csv','utf8').replace(/^﻿/,'').trim().split(/\r?\n/);
  const offOf=b=>uniq.get(b);check('MMS-wise CSV: Office, Bag Number columns + expected bags',csv[0]==='Office,Bag Number'&&JSON.stringify(csv.slice(1))===JSON.stringify(expected('r1').map(b=>offOf(b)+','+b)),csv.slice(0,3).join(' / '));
  await page.setInputFiles('#sorterFilesInput',[samples+'/Regular_Mail_List_Sample.pdf']);
  await page.waitForFunction(()=>/Saved 3 source rows/.test(document.querySelector('#notice').textContent),null,{timeout:30000});
  const st2=await page.$$eval('.sorter-stats strong',s=>s.map(x=>x.textContent));check('PDF upload adds 3 VENGARA bags (12 unique, 3 files)',st2.join()==='12,3,1,0',st2.join());
  await page.fill('#sorterScan','vgr6234500022');await page.press('#sorterScan','Enter');await page.waitForSelector('.sorter-found');
  const found=await page.textContent('#sorterSearchResult');
  check('Scan lookup shows Bag Number, From, Closed To, Mail List ID',/VGR6234500022/.test(found)&&/Kozhikode PH/.test(found)&&/Tirurangadi SO/.test(found)&&/296770001/.test(found)&&/VENGARA/.test(found),found.replace(/\s+/g,' '));
  await page.fill('#sorterScan','TCR3234500005');await page.press('#sorterScan','Enter');await page.waitForTimeout(300);
  check('Lookup of repeated bag lists both source occurrences',(await page.$$('.sorter-found')).length===2);
  const [c]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.click('#sorterCount');await page.waitForSelector('#sorterDownloadPDF',{timeout:60000});await page.click('#sorterDownloadPDF');})()]);
  await c.saveAs(outDir+'/MMS_Count.pdf');await page.click('#closeModal');await page.waitForFunction(()=>document.querySelector('#overlay').hidden);const ct=pdfText(outDir+'/MMS_Count.pdf');fs.writeFileSync(outDir+'/count.txt',ct);
  check('Count PDF generated (office counts + grand total; see count.txt)',/MANIMOOLY/.test(ct)&&/VALANCHERY/.test(ct)&&/VENGARA/.test(ct)&&/12/.test(ct));
  await page.click('#sorterMail');await page.fill('#sorterMailForm [name=from]','Tirur RMS L2U');await page.fill('#sorterMailForm [name=to]','Malappuram HO');await page.fill('#sorterMailForm [name=date]','2026-11-27');
  const [m]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.click('#sorterMailForm button.primary');await page.waitForFunction(()=>document.querySelector('#dialogTitle')?.textContent==='PDF ready'&&document.querySelector('#sorterDownloadPDF'),null,{timeout:60000});await page.click('#sorterDownloadPDF');})()]);
  await m.saveAs(outDir+'/Sorter_Mail_List.pdf');const mt=pdfText(outDir+'/Sorter_Mail_List.pdf');fs.writeFileSync(outDir+'/mail.txt',mt);
  const bags=mt.match(/[A-Z]{3}\d{10}/g)||[];
  check('Mail List PDF has all 12 imported bags exactly once',bags.length===12&&new Set(bags).size===12,bags.length+'');
  check('Mail List PDF header From/To/Set Date',/Tirur RMS L2U/.test(mt)&&/Malappuram HO/.test(mt)&&/27-11-2026|2026-11-27|27\/11\/2026/.test(mt));
  check('No browser errors',!errors.length,errors.join('|'));
  fs.writeFileSync(outDir+'/e2e_sorter_results.json',JSON.stringify(results,null,1));
  await browser.close();proc.kill();const f=results.filter(r=>!r.pass);console.log(`\n${results.length-f.length}/${results.length} passed`);process.exitCode=f.length?1:0;
})().catch(async e=>{console.error(e.message);try{console.log('NOTICE',await globalThis.__p.textContent('#notice'),'| MODAL',await globalThis.__p.textContent('#modalBody'),'| MN',await globalThis.__p.textContent('#modalNotice'));}catch{}process.exit(1);});
