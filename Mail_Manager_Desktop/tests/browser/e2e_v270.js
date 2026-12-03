// v2.7.0 in Chromium: signup without approval, office order (admin), Quantity table colours,
// Section/RTN offices not in Master data (scan, quantity table, default bag) and the New format PDF with long names.
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const [appDir,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
const pdfText=f=>execFileSync('pdftotext',['-layout',f,'-'],{encoding:'utf8'});
(async()=>{
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'v270-'));const {url,proc}=await start(appDir,data);
  const browser=await chromium.launch();const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1366,height:900}});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let promptAnswer='';page.on('dialog',d=>d.type()==='prompt'?d.accept(promptAnswer):d.accept());
  const api=(p0,a,p={})=>p0.evaluate(async([a,q])=>{const r=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a,...q})});return {status:r.status,body:await r.json()};},[a,p]);
  const noticeHas=re=>page.waitForFunction(r=>new RegExp(r).test(document.querySelector('#notice').textContent),re.source,{timeout:20000});
  await start.open(page,url);
  check('Version v2.7.0',/v2\.7\.0/.test(await page.textContent('#appVersion')));

  // ---- 3. Signup: active User at once, no Temporary ID, no Pending tab
  const c2=await browser.newContext({viewport:{width:1100,height:800}});const p2=await c2.newPage();p2.on('pageerror',e=>errors.push(e.message));
  await p2.goto(url);await p2.waitForSelector('#signupLink');await p2.click('#signupLink');
  check('Signup screen says User at once',/works at once as a normal User/.test(await p2.textContent('#signupForm')));
  await p2.fill('#suEmp','emp701');await p2.fill('#suName','New Clerk');await p2.fill('#suPassword','clerk-701');await p2.fill('#suPassword2','clerk-701');
  await p2.click('#signupForm button.primary');await p2.waitForSelector('#signupDone');
  const doneText=await p2.textContent('#authScreen');check('Account created, no Temporary ID shown',/Account created/.test(doneText)&&!/Temporary/.test(doneText),doneText.slice(0,120));
  await p2.screenshot({path:outDir+'/signup_done.png'});
  await p2.click('#signupDone');await p2.fill('#authPassword','clerk-701');await p2.click('#authForm button.primary');await p2.waitForSelector('#logoutBtn',{timeout:15000});
  check('New user logs in at once as User',/EMP701/.test(await p2.textContent('#userBox'))&&/User/.test(await p2.textContent('#userBox')));
  const who=(await api(p2,'whoami')).body.user;check('Role is user (no admin power)',who.role==='user',JSON.stringify(who));
  check('User cannot open admin API',(await api(p2,'users')).status===403);
  await c2.close();
  await page.click('nav button[data-page="admin"]');await page.waitForSelector('[data-admin-tab="users"]');
  check('Admin: no Pending signups tab',!(await page.$('[data-admin-tab="pending"]')));
  check('Admin: EMP701 listed Active / User',await page.evaluate(()=>[...document.querySelectorAll('#view tr')].some(tr=>/EMP701/.test(tr.textContent)&&/User/.test(tr.textContent)&&/Active/.test(tr.textContent))));

  // ---- 5. Admin: arrange office order
  let s=(await api(page,'state')).body.state;
  const rid=s.routes.find(r=>s.offices.filter(o=>o.routeId===r.id).length>=3).id,before=s.offices.filter(o=>o.routeId===rid).map(o=>o.id);
  await page.click('nav button[data-page="settings"]');await page.waitForSelector('#arrangeOffices');
  await page.click('#arrangeOffices');await page.waitForSelector('#orderRoute');await page.selectOption('#orderRoute',rid);await page.waitForSelector(`[data-order-move="${before[1]}|-1"]`);
  await page.click(`[data-order-move="${before[1]}|-1"]`);   // 2nd office to the top
  await page.click(`[data-order-move="${before[0]}|1"]`);    // the old first goes further down (now 2nd -> 3rd)
  const shown=await page.$$eval('[data-order-row]',r=>r.map(x=>x.dataset.orderRow));
  check('Arrange: ▲ ▼ change the list before saving',shown[0]===before[1]&&shown[2]===before[0],JSON.stringify(shown.slice(0,3)));
  await page.screenshot({path:outDir+'/office_order.png'});
  await page.click('#orderSave');await start.confirmMaster(page);await noticeHas(/Office order saved/);
  s=(await api(page,'state')).body.state;const after=s.offices.filter(o=>o.routeId===rid).map(o=>o.id);
  check('Order saved on the server',JSON.stringify(after)===JSON.stringify(shown),JSON.stringify(after.slice(0,3)));
  await page.click('#closeModal').catch(()=>{});await page.evaluate(()=>closeModal());

  // ---- 4. Quantity table colours (MMS)
  await page.click('nav button[data-page="entry"]');await page.waitForSelector('#bulk');await page.click('#bulk');await page.waitForSelector('#bulkTable input');
  await page.selectOption('#bulkRoute',rid);await page.waitForSelector('#bulkTable input');
  const firstRowOffice=await page.$eval('#bulkTable tbody tr td',td=>td.textContent);
  check('Quantity table follows the new office order',firstRowOffice===s.offices.find(o=>o.id===after[0]).name,firstRowOffice);
  const cells=await page.$$('#bulkTable tbody tr:nth-child(2) input');await cells[0].focus();await cells[0].fill('3');await cells[1].focus();
  const colours=await page.evaluate(()=>{const tr=document.querySelector('#bulkTable tbody tr:nth-child(2)'),other=document.querySelector('#bulkTable tbody tr:nth-child(3)');
    const bg=e=>getComputedStyle(e).backgroundColor;return {active:bg(tr.children[2]),other:bg(other.children[2]),first:bg(tr.children[0]),filled:bg(tr.querySelectorAll('input')[0]),empty:bg(other.querySelector('input'))};});
  check('Row being entered has its own colour',colours.active!==colours.other&&colours.active==='rgb(255, 243, 196)',JSON.stringify(colours));
  check('Filled cell is tinted',colours.filled!==colours.empty,JSON.stringify(colours));
  await page.screenshot({path:outDir+'/quantity_table_colours.png'});
  await page.evaluate(()=>closeModal());

  // ---- 1. Section/RTN: office not in Master data
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('#entryOffice');
  check('Destination office placeholder invites typing',/type/i.test(await page.getAttribute('#entryOffice','placeholder')));
  await page.selectOption('#entryMode','manual');
  await page.fill('#entryOffice','Kozhikode International Speed Post Processing Hub Annexe');await page.fill('#entryFrom','Tirur RMS L2U');await page.fill('#entryQty','2');
  await page.click('#entryForm button.primary');await page.waitForFunction(()=>(S.extras?.customOffices||[]).length===1&&S.bags.some(b=>b.scope==='2A'&&b.office.startsWith('x-')),null,{timeout:20000});
  s=(await api(page,'state')).body.state;const cid=s.extras.customOffices[0].id;
  check('Scan Bags: unknown office added for Section/RTN only',s.extras.customOffices[0].name==='Kozhikode International Speed Post Processing Hub Annexe'&&s.bags.some(b=>b.office===cid&&b.qty===2));
  check('Master data unchanged',s.offices.every(o=>!o.id.startsWith('x-')));
  await page.waitForFunction(()=>/Kozhikode International/.test(document.querySelector('#entries').textContent));
  check('Office totals show the new office',/Not in Master data|Kozhikode International/.test(await page.textContent('#entries')));
  // Quantity table: + Add office row
  await page.click('#bulk');await page.waitForSelector('#bulkAddOffice');
  promptAnswer='Feroke Railway Mail Service Sub Record Office (Night Section)';await page.click('#bulkAddOffice');
  await page.waitForFunction(()=>document.querySelector('#bulkRoute').value==='__custom'&&document.querySelectorAll('#bulkTable tbody tr').length===2,null,{timeout:20000});
  s=(await api(page,'state')).body.state;const fid=s.extras.customOffices.find(o=>/Feroke/.test(o.name)).id;
  await page.fill(`#bulkTable input[data-o="${fid}"]`,'5');await page.fill('#bulkFrom','Tirur RMS L2U');await page.click('#saveBulk');await noticeHas(/Manual quantities saved/);
  s=(await api(page,'state')).body.state;
  check('Quantity table: row for office not in Master data saved',s.bags.filter(b=>b.office===fid&&b.scope==='2A').reduce((n,b)=>n+b.qty,0)===5);
  await page.screenshot({path:outDir+'/quantity_custom_office.png'});await page.evaluate(()=>closeModal());
  // MMS Quantity table does not show them
  check('MMS cannot use these offices',(await api(page,'mutate',{op:'add',id:s.id,rev:s.rev,rows:[{scope:'mms',office:fid,type:s.types[0].id,closed:'X',number:'',qty:1}]})).status>=400);
  // ML with a long free-text To office
  s=(await api(page,'state')).body.state;
  await api(page,'mutate',{op:'ml',id:s.id,rev:s.rev,scope:'2A',from_office:'Tirur RMS L2U',to_office:'Thiruvananthapuram Head Post Office Accounts Branch Delivery',mls:1,bags:3});

  // ---- 2. New format PDF with long names
  await page.reload();await page.waitForSelector('#logoutBtn');
  s=(await api(page,'state')).body.state;const cm=(await api(page,'newformat-columns')).body;
  await api(page,'newformat-columns',{mapping:{...cm.mapping,...Object.fromEntries(s.types.map(t=>[t.code.trim().toUpperCase(),cm.mapping[t.code.trim().toUpperCase()]||'TC']))}});
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('#handoverFormat');await page.check('#handoverFormat');
  const [dl]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.click('#handoverPDF');await page.waitForSelector('#savePDFFile',{timeout:60000});await page.click('#savePDFFile');})()]);
  const f=outDir+'/New_Format_long_names.pdf';await dl.saveAs(f);await page.evaluate(()=>closeModal());const t=pdfText(f);fs.writeFileSync(f+'.txt',t);
  check('New format PDF prints the offices not in Master data',/Kozhikode/.test(t)&&/Feroke Railway Mail/.test(t)&&/Thiruvananthapuram/.test(t)&&/Annexe/.test(t));
  const hist=(await api(page,'prints',{id:s.id})).body;check('Layout handover-columns-v5',hist[0].layoutVersion.startsWith('handover-columns-v5'),hist[0].layoutVersion);
  try{execFileSync('pdftoppm',['-r','80','-png','-f','1','-l','1',f,outDir+'/new_format_long_names']);}catch{}

  check('No page errors',!errors.length,errors.join(' | '));
  fs.writeFileSync(outDir+'/results.json',JSON.stringify(results,null,2));
  console.log(results.filter(r=>r.pass).length+'/'+results.length+' passed');
  await browser.close();proc.kill();process.exit(results.every(r=>r.pass)?0:1);
})().catch(async e=>{console.error(e);process.exit(1);});
