// v2.5.0 in Chromium: old versions blocked (Option A), Allowed versions, Signup + temporary ID, New format PDF.
// Usage: node e2e_v250.js APP_DIR OUT_DIR OLD_APP_DIR [OLD_APP_DIR ...]
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync,spawnSync}=require('child_process');
const [appDir,outDir,...oldApps]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
const pdfText=f=>execFileSync('pdftotext',['-layout',f,'-'],{encoding:'utf8'});
const api=(page,a,p={})=>page.evaluate(async([a,q])=>{const r=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a,...q})});return {status:r.status,body:await r.json()};},[a,p]);
(async()=>{
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'v250-'));
  // Seed the data folder with a real older version first (so v2.5.0 has to move it).
  if(oldApps[0]){const {url,proc}=await start(oldApps[0],data);const b0=await chromium.launch();const p0=await b0.newPage();await start.open(p0,url);await api(p0,'exit');await new Promise(r=>proc.on('exit',r));await b0.close();}
  let {url,proc}=await start(appDir,data);
  const browser=await chromium.launch();let ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1366,height:900}});
  let page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await start.open(page,url);
  check('Version v2.5.x',/v2\.5\.\d+/.test(await page.textContent('#appVersion')));
  check('Data moved to mail-manager-v3.sqlite; recovery copy made',fs.existsSync(data+'/mail-manager-v3.sqlite')&&fs.readdirSync(data+'/recovery').some(f=>f.includes('before-v2-5-0')));
  const s0=(await api(page,'state')).body.state;check('Existing Set still there after the move',!!s0.id);

  // ---- 1. Signup in the UI
  await page.click('#logoutBtn');await page.waitForSelector('#signupLink');
  await page.click('#signupLink');await page.fill('#suEmp','emp501');await page.fill('#suName','New Clerk');await page.fill('#suPassword','clerk-501');await page.fill('#suPassword2','clerk-501');await page.click('#signupForm button.primary');
  await page.waitForSelector('#tempId');const tempId=(await page.textContent('#tempId')).trim(),tempPw=(await page.textContent('#tempPassword')).trim();
  await page.screenshot({path:outDir+'/signup_temp.png'});
  check('Signup shows Temporary ID and password once',/^TMP\d{4}$/.test(tempId)&&tempPw.length===8,tempId);
  await page.click('#tempDone');await page.fill('#authEmp','EMP501');await page.fill('#authPassword','clerk-501');await page.click('#authForm button.primary');
  await page.waitForSelector('#authError:not([hidden])');check('Own ID refused until approval (names the temporary ID)',/approval/.test(await page.textContent('#authError'))&&(await page.textContent('#authError')).includes(tempId));
  await page.fill('#authEmp',tempId);await page.fill('#authPassword',tempPw);await page.click('#authForm button.primary');await page.waitForSelector('#logoutBtn');
  check('Temporary ID works; shown as Temporary ID',/Temporary ID/.test(await page.textContent('#userBox')));
  const made=[];for(const d of ['2031-03-01','2031-03-02','2031-03-03']){const r=await api(page,'new',{date:d,name:'TMP SET',source:s0.id});made.push(r.body.id);}
  check('Temporary ID can work in more than 2 Sets (no limit until decision)',made.every(Boolean));
  check('Temporary ID has no admin access',(await api(page,'pending-signups')).status===403);
  await page.click('#logoutBtn');await page.waitForSelector('#authForm');
  await page.fill('#authEmp',start.ADMIN.emp_id);await page.fill('#authPassword',start.ADMIN.password);await page.click('#authForm button.primary');await page.waitForSelector('#logoutBtn');
  await page.click('nav button[data-page="admin"]');await page.waitForSelector('[data-admin-tab="pending"]');
  check('Admin tab shows pending count',/Pending signups \(1\)/.test(await page.textContent('[data-admin-tab="pending"]')));
  await page.click('[data-admin-tab="pending"]');await page.waitForSelector('[data-sd-approve="EMP501"]');await page.screenshot({path:outDir+'/pending.png',fullPage:true});
  check('Pending row shows temporary ID and its 3 Sets',(await page.textContent('#view')).includes(tempId)&&/\b3\b/.test(await page.$eval('[data-sd-approve="EMP501"]',b=>b.closest('tr').cells[4].textContent)));
  await page.click('[data-sd-approve="EMP501"]');await page.waitForFunction(()=>/approved/.test(document.querySelector('#notice').textContent));
  const list=(await api(page,'list')).body;check('Approve: Sets of the temporary ID now owned by EMP501',made.every(id=>list.find(x=>x.id===id).created_by==='EMP501'));
  // reject path
  const r2=(await api(page,'signup',{emp_id:'EMP502',name:'Other',password:'other-502'})).body;
  await page.click('[data-admin-tab="users"]');await page.click('[data-admin-tab="pending"]');await page.waitForSelector('[data-sd-reject="EMP502"]');
  await page.click('[data-sd-reject="EMP502"]');await page.waitForFunction(()=>/rejected/.test(document.querySelector('#notice').textContent));
  // check logins in a second context
  const c2=await browser.newContext();const p2=await c2.newPage();await p2.goto(url);await p2.waitForSelector('#authForm');
  const tryLogin=async(id,pw)=>{await p2.fill('#authEmp',id);await p2.fill('#authPassword',pw);await p2.click('#authForm button.primary');await p2.waitForFunction(()=>document.querySelector('#authError')?.hidden===false||!!document.querySelector('#logoutBtn')||!document.querySelector('#authForm'),null,{timeout:10000}).catch(()=>{});await p2.waitForLoadState();await p2.waitForTimeout(300);if(await p2.$('#logoutBtn'))return 'OK';if(!(await p2.$('#authForm')))return (await p2.waitForSelector('#logoutBtn',{timeout:10000}).then(()=>'OK',()=>'no app'));return await p2.textContent('#authError');};
  check('Temporary ID stops after approval',/incorrect|disabled/.test(await tryLogin(tempId,tempPw)));
  check('Rejected user cannot log in',/rejected/.test(await tryLogin('EMP502','other-502')));
  check('Rejected temporary ID stops',/incorrect|disabled/.test(await tryLogin(r2.temp_id,r2.temp_password)));
  check('Approved user logs in with own ID',(await tryLogin('EMP501','clerk-501'))==='OK');await c2.close();

  // ---- 2. New format PDF + admin column mapping
  await page.click('[data-admin-tab="columns"]');await page.waitForSelector('[data-colmap]');
  const mapped=await page.$$eval('[data-colmap]',s=>Object.fromEntries(s.map(x=>[x.dataset.colmap,x.value])));
  check('Default mapping: PL→PRCL, L & L/E→MAIL, PKT, SPL, AC TB→TB',mapped.PL==='PRCL'&&mapped.L==='MAIL'&&mapped['L/E']==='MAIL'&&mapped.PKT==='PKT'&&mapped.SPL==='SPL'&&mapped['AC TB']==='TB');
  await page.screenshot({path:outDir+'/columns_admin.png',fullPage:true});
  let s=(await api(page,'state')).body.state;
  const T=c=>s.types.find(t=>t.code===c).id;
  await api(page,'mutate',{op:'add',id:s.id,rev:s.rev,rows:[{scope:'2A',office:'o3',type:T('PL'),closed:'Kodinhi SO',number:'CBL0123456789',qty:1},{scope:'2A',office:'o3',type:T('L/E'),closed:'Tirur RMS L2U',number:'',qty:2},{scope:'2A',office:'o5',type:T('SPD'),closed:'ICH Tirur',number:'',qty:1}]});
  s=(await api(page,'state')).body.state;await api(page,'mutate',{op:'ml',id:s.id,rev:s.rev,scope:'2A',from_office:'Tirur RMS L2U',to_office:'PH CALICUT',mls:1,bags:4});
  await page.reload();await page.waitForSelector('#logoutBtn');
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('#handoverFormat');
  check('Existing / New format switch on Section/RTN ML page',(await page.textContent('#view .handover-head')).includes('New format'));
  await page.check('#handoverFormat');
  await page.click('#handoverPDF');await page.waitForFunction(()=>/no column in the New format: SPD/.test(document.querySelector('#notice').textContent),null,{timeout:30000});
  check('Unmapped bag type (SPD) stops the New format PDF with a clear message',true);
  await page.click('nav button[data-page="admin"]');await page.click('[data-admin-tab="columns"]');await page.selectOption('[data-colmap="SPD"]','TC');await page.click('#saveColumns');await page.waitForFunction(()=>/columns saved/.test(document.querySelector('#notice').textContent));
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('#handoverPDF');
  const [dl]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.click('#handoverPDF');await page.waitForSelector('#savePDFFile',{timeout:60000});await page.click('#savePDFFile');})()]);
  const f=outDir+'/New_Format_Mail_List.pdf';await dl.saveAs(f);await page.click('#closeModal');const t=pdfText(f);fs.writeFileSync(f+'.txt',t);
  check('New format PDF: headings and groups',/DETAILS OF DUE MAILS AND UNUSUAL MAILS/.test(t)&&/DUE MAILS/.test(t)&&/UNUSUAL MAILS/.test(t)&&/DO Signature/.test(t)&&/Date Stamp RO/.test(t));
  check('New format PDF: ML in TB, PL details, L/E, SPD (printed SP) in T/C',/ML WITH \( 4 \) Bags/.test(t)&&/PL \( CBL0123456789 \)/.test(t)&&/L\/E/.test(t)&&/^\s+SP\s*$/m.test(t));
  check('New format PDF: TOTAL row 1 2 0 0 1 0 0 1',/TOTAL\s+1\s+2\s+0\s+0\s+1\s+0\s+0\s+1/.test(t));
  check('File name marks New format',/_New_Format\.pdf$/.test(dl.suggestedFilename()),dl.suggestedFilename());
  const hist=(await api(page,'prints',{id:s.id})).body;check('PDF history: New format current',hist[0].current&&hist[0].layoutVersion.startsWith('handover-columns-'));
  await page.uncheck('#handoverFormat');
  const [dl2]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.click('#handoverPDF');await page.waitForSelector('#savePDFFile',{timeout:60000});await page.click('#savePDFFile');})()]);
  await dl2.saveAs(outDir+'/Existing.pdf');await page.click('#closeModal');check('Existing format still produces the earlier layout',/Loose Bags/.test(pdfText(outDir+'/Existing.pdf'))&&!/UNUSUAL MAILS/.test(pdfText(outDir+'/Existing.pdf')));

  // ---- 3. Allowed versions: a 2.5.1 copy blocks 2.5.0
  await api(page,'exit');await new Promise(r=>proc.on('exit',r));
  // A newer copy of this app (current version + 0.0.50) blocks the current version.
  const CUR=fs.readFileSync(appDir+'/core.py','utf8').match(/VERSION='([0-9.]+)'/)[1],NEXT=CUR.replace(/\d+$/,n=>String(+n+50)),rx=v=>new RegExp(v.replace(/\./g,'\\.'));
  const v251=fs.mkdtempSync(path.join(os.tmpdir(),'appnext-'));
  for(const n of ['server.py','launcher.py','core.py','sorter_store.py','auth.py','guard.py','seed.json'])fs.copyFileSync(appDir+'/'+n,v251+'/'+n);
  fs.cpSync(appDir+'/web',v251+'/web',{recursive:true});
  fs.writeFileSync(v251+'/core.py',fs.readFileSync(v251+'/core.py','utf8').replace("VERSION='"+CUR+"'","VERSION='"+NEXT+"'"));
  ({url,proc}=await start(v251,data));page=await ctx.newPage();page.on('dialog',d=>d.accept());await start.open(page,url);
  await page.click('nav button[data-page="admin"]');await page.click('[data-admin-tab="versions"]');await page.waitForSelector(`[data-version="${CUR}"]`);
  check(`Allowed versions lists ${CUR} and ${NEXT}; current one cannot be unticked`,await page.$eval(`[data-version="${NEXT}"]`,c=>c.disabled)&&!(await page.$eval(`[data-version="${CUR}"]`,c=>c.disabled)));
  await page.uncheck(`[data-version="${CUR}"]`);await page.click('#saveVersions');await page.waitForFunction(v=>document.querySelector('#notice').textContent.includes('Blocked: '+v),CUR);
  await page.screenshot({path:outDir+'/versions.png',fullPage:true});
  await api(page,'exit');await new Promise(r=>proc.on('exit',r));
  ({url,proc}=await start(appDir,data));page=await ctx.newPage();await page.goto(url);await page.waitForSelector('h1');
  const blockedText=await page.textContent('body');await page.screenshot({path:outDir+'/update_required.png'});
  check(`Blocked ${CUR} shows "Update required" and names ${NEXT}`,/Update required/.test(blockedText)&&rx(NEXT).test(blockedText)&&/admin അനുവദിച്ചിട്ടില്ല/.test(blockedText));
  check('Blocked version refuses login/API',(await api(page,'login',{emp_id:start.ADMIN.emp_id,password:start.ADMIN.password})).status===403);
  proc.kill();await new Promise(r=>setTimeout(r,500));

  // ---- 4. Real old versions on the same data folder stop with the guard message
  for(const old of oldApps){
    const r=spawnSync('python3',[old+'/server.py','--no-browser','--data-dir',data],{encoding:'utf8',timeout:20000});
    const label=path.basename(old);
    check('Old app '+label+' blocked at startup with message',r.status!==0&&/This old version is blocked/.test(r.stderr),(r.stderr||'').trim().split('\n').pop());
  }
  check('Real data untouched by old versions',fs.statSync(data+'/mail-manager-v3.sqlite').size>0);
  check('No browser errors',!errors.length,errors.join(' | '));
  fs.writeFileSync(outDir+'/e2e_v250_results.json',JSON.stringify(results,null,1));
  await browser.close();const f2=results.filter(r=>!r.pass);console.log(`\n${results.length-f2.length}/${results.length} passed`);process.exitCode=f2.length?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
