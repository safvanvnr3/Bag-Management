// v2.5.1 in Chromium: APT switch with the shipped office master (offices already in VENGARA / VELIMUKKU),
// admin's OFF choice in Admin > APT offices, real Copy -> Ctrl+V paste; New format total line.
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const [appDir,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
(async()=>{
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'v251-'));const {url,proc}=await start(appDir,data);
  const browser=await chromium.launch();const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1366,height:900}});
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url).origin});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const api=(a,p={})=>page.evaluate(async([a,q])=>{const r=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a,...q})});return {status:r.status,body:await r.json()};},[a,p]);
  await start.open(page,url);
  check('Version v2.5.x',/v2\.5\.\d+/.test(await page.textContent('#appVersion')));
  const s=(await api('state')).body.state,R=Object.fromEntries(s.routes.map(r=>[r.name,r.id]));
  // Admin > APT offices: OFF -> Tirurangadi to KUTTIPPURAM, Abdurahiman Nagar to PONNANI, others = master
  await page.click('nav button[data-page="admin"]');await page.click('[data-admin-tab="apt"]');await page.waitForSelector('[data-apt-off="TIRURANGADISO"]');
  check('APT tab shows ON MMS and master MMS for OFF',/VENGARA/.test(await page.textContent('#view'))&&/As in office master \(VENGARA\)/.test(await page.textContent('#view')));
  await page.selectOption('[data-apt-off="TIRURANGADISO"]','KUTTIPPURAM');await page.selectOption('[data-apt-off="ABDURAHIMANNAGARSO"]','PONNANI');
  await page.click('#saveApt');await page.waitForFunction(()=>/APT offices saved/.test(document.querySelector('#notice').textContent));
  await page.screenshot({path:outDir+'/admin_apt.png',fullPage:true});
  // Sorter
  const csv='Bag Number,Closed By,Closed To\r\nAPT0000000001,Kozhikode PH,Tirurangadi SO\r\nAPT0000000002,Kozhikode PH,TanurMBR SO\r\nAPT0000000003,Kozhikode PH,Parpanangadi SO\r\nAPT0000000004,Kozhikode PH,Abdurahiman Nagar SO\r\nVGR0000000005,Kozhikode PH,Tanalur SO\r\n';
  const f=outDir+'/apt.csv';fs.writeFileSync(f,csv);
  await page.click('nav button[data-page="sorter"]');await page.waitForSelector('#sorterAdd');await page.setInputFiles('#sorterFilesInput',[f]);
  await page.waitForFunction(()=>/Saved 5 source rows/.test(document.querySelector('#notice').textContent));
  await page.evaluate(()=>{const t=document.createElement('textarea');t.id='pasteTarget';t.style.cssText='position:fixed;left:0;top:0;width:180px;height:60px;z-index:1';document.body.append(t);});
  const copy=async(name)=>{const b=await page.$(`[data-sorter-copy="${R[name]}"]`);if(await b.isDisabled())return [];await page.evaluate(()=>document.querySelector('#notice').textContent='');await page.fill('#pasteTarget','');await b.click();
    await page.waitForFunction(n=>document.querySelector('#notice').textContent.includes('copied for '+n),name);await page.focus('#pasteTarget');await page.keyboard.press('Control+V');return (await page.inputValue('#pasteTarget')).split(/\r?\n/).filter(Boolean).sort();};
  const J=x=>JSON.stringify(x);
  check('Switch ON by default',await page.$eval('#sorterApt',e=>e.checked));
  let V=await copy('VENGARA'),K=await copy('VELIMUKKU'),T=await copy('KUTTIPPURAM'),P=await copy('PONNANI');
  check('ON: VENGARA = Tirurangadi, TanurMBR, Parpanangadi + Tanalur',J(V)===J(['APT0000000001','APT0000000002','APT0000000003','VGR0000000005']),J(V));
  check('ON: VELIMUKKU = Abdurahiman Nagar',J(K)===J(['APT0000000004']),J(K));
  check('ON: KUTTIPPURAM / PONNANI get none of them',T.length===0&&P.length===0);
  await page.evaluate(()=>document.querySelector('#pasteTarget').remove());
  await page.uncheck('#sorterApt');await page.waitForFunction(()=>/APT OFF/.test(document.querySelector('#notice').textContent));
  await page.evaluate(()=>{const t=document.createElement('textarea');t.id='pasteTarget';t.style.cssText='position:fixed;left:0;top:0;width:180px;height:60px;z-index:1';document.body.append(t);});
  const hint=await page.textContent('#sorterRoot .sorter-grid');
  check('OFF hint names the admin choices',/Tirurangadi SO → KUTTIPPURAM/.test(hint)&&/Abdurahiman Nagar SO → PONNANI/.test(hint)&&/TanurMBR SO → VENGARA/.test(hint),hint.slice(0,240));
  V=await copy('VENGARA');K=await copy('VELIMUKKU');T=await copy('KUTTIPPURAM');P=await copy('PONNANI');
  check('OFF: Tirurangadi moves to KUTTIPPURAM (admin choice)',J(T)===J(['APT0000000001']),J(T));
  check('OFF: Abdurahiman Nagar moves to PONNANI (admin choice)',J(P)===J(['APT0000000004']),J(P));
  check('OFF: TanurMBR, Parpanangadi stay in VENGARA (master)',J(V)===J(['APT0000000002','APT0000000003','VGR0000000005']),J(V));
  check('OFF: VELIMUKKU now empty',K.length===0);
  await page.screenshot({path:outDir+'/sorter_off.png',fullPage:true});
  const [c]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.click('#sorterCount');await page.waitForSelector('#sorterDownloadPDF',{timeout:60000});await page.click('#sorterDownloadPDF');})()]);
  await c.saveAs(outDir+'/count_off.pdf');const ct=execFileSync('pdftotext',['-layout',outDir+'/count_off.pdf','-'],{encoding:'utf8'});
  check('Count PDF follows OFF choice (Tirurangadi under KUTTIPPURAM)',/KUTTIPPURAM[\s\S]*Tirurangadi SO/.test(ct)&&!/VELIMUKKU/.test(ct));
  check('No browser errors',!errors.length,errors.join(' | '));
  fs.writeFileSync(outDir+'/e2e_v251_results.json',JSON.stringify(results,null,1));
  await browser.close();proc.kill();const fl=results.filter(r=>!r.pass);console.log(`\n${results.length-fl.length}/${results.length} passed`);process.exitCode=fl.length?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
