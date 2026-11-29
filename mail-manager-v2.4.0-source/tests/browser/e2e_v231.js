// v2.3.1: APT toggle (real Copy -> paste, ON and OFF) and the one-time owner reset when upgrading a v2.3.0 install.
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path');
const [newDir,oldDir,samples,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
const api=(page,a,p={})=>page.evaluate(async([a,q])=>{const r=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a,...q})});return {status:r.status,body:await r.json()};},[a,p]);
(async()=>{
  const browser=await chromium.launch();
  // ---- A. APT toggle
  {
    const data=fs.mkdtempSync(path.join(os.tmpdir(),'apt-'));const {url,proc}=await start(newDir,data);
    const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1366,height:900}});await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url).origin});
    const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await start.open(page,url);
    // Move the four APT offices to other MMS in the office master (as an office would for normal despatch).
    let s=(await api(page,'state')).body.state;const rid=n=>s.routes.find(r=>r.name===n).id;
    const offices=s.offices.map(o=>['Tirurangadi SO','TanurMBR SO','Parpanangadi SO'].includes(o.name)?{...o,routeId:rid('MANIMOOLY')}:o.name==='Abdurahiman Nagar SO'?{...o,routeId:rid('PONNANI')}:o);
    const r=await api(page,'mutate',{op:'masters',id:s.id,rev:s.rev,config:{routes:s.routes,offices,types:s.types,destinations:s.destinations,aliases:s.aliases},confirm:{...start.ADMIN,understood:true}});
    check('Master moved APT offices to MANIMOOLY / PONNANI',r.status===200);
    await page.reload();await page.waitForSelector('#logoutBtn');
    await page.click('nav button[data-page="sorter"]');await page.waitForSelector('#sorterAdd');
    // Fictional rows: one bag for each APT office + one ordinary MANIMOOLY office.
    const csv='Bag Number,Closed By,Closed To\r\nAPT0000000001,Kozhikode PH,Tirurangadi SO\r\nAPT0000000002,Kozhikode PH,TanurMBR SO\r\nAPT0000000003,Kozhikode PH,Parpanangadi SO\r\nAPT0000000004,Kozhikode PH,Abdurahiman Nagar SO\r\nMAN0000000005,Kozhikode PH,Wandoor SO\r\n';
    const f=path.join(outDir,'apt_sample.csv');fs.writeFileSync(f,csv);
    await page.setInputFiles('#sorterFilesInput',[f]);await page.waitForFunction(()=>/Saved 5 source rows/.test(document.querySelector('#notice').textContent));
    check('Toggle "For Despatching in APT" present and ON by default',await page.$eval('#sorterApt',e=>e.checked)&&(await page.textContent('.apt-toggle')).includes('For Despatching in APT'));
    await page.evaluate(()=>{const t=document.createElement('textarea');t.id='pasteTarget';t.style.cssText='position:fixed;left:0;top:0;width:200px;height:80px;z-index:1';document.body.append(t);});
    const copy=async(route)=>{const name=s.routes.find(r=>r.id===route).name;await page.evaluate(()=>{document.querySelector('#notice').textContent='';});await page.fill('#pasteTarget','');await page.click(`[data-sorter-copy="${route}"]`);await page.waitForFunction(n=>document.querySelector('#notice').textContent.includes('copied for '+n),name);await page.focus('#pasteTarget');await page.keyboard.press('Control+V');return (await page.inputValue('#pasteTarget')).split(/\r?\n/).filter(Boolean);};
    const routes=Object.fromEntries(s.routes.map(r=>[r.name,r.id]));
    const on={V:await copy(routes.VENGARA),K:await copy(routes.VELIMUKKU),M:await copy(routes.MANIMOOLY)};
    check('APT ON: VENGARA copy = Tirurangadi, TanurMBR, Parpanangadi bags',JSON.stringify([...on.V].sort())===JSON.stringify(['APT0000000001','APT0000000002','APT0000000003']),JSON.stringify(on));
    check('APT ON: VELIMUKKU copy = Abdurahiman Nagar bag',JSON.stringify(on.K)===JSON.stringify(['APT0000000004']));
    check('APT ON: MANIMOOLY copy keeps only its own office',JSON.stringify(on.M)===JSON.stringify(['MAN0000000005']));
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click(`[data-sorter-csv="${routes.VENGARA}"]`)]);await dl.saveAs(outDir+'/VENGARA_apt.csv');
    const c=fs.readFileSync(outDir+'/VENGARA_apt.csv','utf8').replace(/^﻿/,'').trim().split(/\r?\n/);
    check('CSV: Office, Bag Number columns',c[0]==='Office,Bag Number'&&c.slice(1).every(l=>/^(Tirurangadi SO|TanurMBR SO|Parpanangadi SO),APT\d{10}$/.test(l)),c.join(' / '));
    await page.evaluate(()=>document.querySelector('#pasteTarget').remove());
    await page.uncheck('#sorterApt');await page.waitForFunction(()=>/APT OFF/.test(document.querySelector('#notice').textContent));
    await page.evaluate(()=>{const t=document.createElement('textarea');t.id='pasteTarget';t.style.cssText='position:fixed;left:0;top:0;width:200px;height:80px;z-index:1';document.body.append(t);});
    const off={M:await copy(routes.MANIMOOLY),P:await copy(routes.PONNANI)};
    check('APT OFF: office master used (MANIMOOLY gets the 3, PONNANI gets Abdurahiman Nagar)',JSON.stringify([...off.M].sort())===JSON.stringify(['APT0000000001','APT0000000002','APT0000000003','MAN0000000005'])&&JSON.stringify(off.P)===JSON.stringify(['APT0000000004']),JSON.stringify(off));
    check('VENGARA Copy disabled when APT OFF (no bags)',await page.$eval(`[data-sorter-copy="${routes.VENGARA}"]`,b=>b.disabled));
    await page.reload();await page.waitForSelector('#logoutBtn');await page.click('nav button[data-page="sorter"]');await page.waitForSelector('#sorterApt');
    check('Toggle choice remembered on this computer',!(await page.$eval('#sorterApt',e=>e.checked)));
    await page.check('#sorterApt');
    check('No browser errors (APT)',!errors.length,errors.join('|'));
    await ctx.close();proc.kill();
  }
  // ---- B. Upgrade an existing v2.3.0 install: earlier Sets become blank-owner, later Sets keep owners
  {
    const data=fs.mkdtempSync(path.join(os.tmpdir(),'up230-'));let {url,proc}=await start(oldDir,data);
    let page=await browser.newPage();await start.open(page,url);
    let s=(await api(page,'state')).body.state;check('v2.3.0 assigned the earlier Set to the admin',s.owner==='ADM001');
    const later=(await api(page,'new',{date:'2026-12-24',name:'AFTER LOGIN',source:s.id})).body;
    await api(page,'exit');await new Promise(r=>proc.on('exit',r));await page.close();
    ({url,proc}=await start(newDir,data));page=await browser.newPage();await start.open(page,url);
    const list=(await api(page,'list')).body;
    check('v2.3.1: earlier Set owner blank',list.find(x=>x.id===s.id).created_by==='');
    check('v2.3.1: Set created after login keeps its owner',list.find(x=>x.id===later.id).created_by==='ADM001');
    await page.click('nav button[data-page="sets"]');await page.waitForSelector('#setsTable');await page.screenshot({path:outDir+'/saved_sets.png',fullPage:true});
    check('Saved Sets shows "— (shared)" for blank owner',(await page.textContent('#setsTable')).includes('(shared)'));
    await browser.close();proc.kill();
  }
  fs.writeFileSync(outDir+'/e2e_v231_results.json',JSON.stringify(results,null,1));
  const f=results.filter(r=>!r.pass);console.log(`\n${results.length-f.length}/${results.length} passed`);process.exitCode=f.length?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
