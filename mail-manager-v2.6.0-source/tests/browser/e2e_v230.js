// v2.3.0 in real Chromium: login/admin, ownership, one Set per date, master confirmation, abstracts, PDFs.
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const [appDir,samples,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
const pdfText=f=>execFileSync('pdftotext',['-layout',f,'-'],{encoding:'utf8'});
const fonts=f=>execFileSync('pdffonts',[f],{encoding:'utf8'});
const ADMIN=start.ADMIN,USER={emp_id:'EMP2001',name:'Clerk One',password:'clerk-pass1'};
(async()=>{
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'mm23-'));const {url,proc}=await start(appDir,data);
  const browser=await chromium.launch();let ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1366,height:900}});
  let page=await ctx.newPage();globalThis.__p=page;const errors=[];const watch=pg=>{pg.on('pageerror',e=>errors.push(e.message));pg.on('dialog',d=>d.accept());};watch(page);
  const api=(a,p={})=>page.evaluate(async([a,q])=>{const r=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a,...q})});return {status:r.status,body:await r.json()};},[a,p]);
  const notice=()=>page.textContent('#notice');
  const waitNotice=re=>page.waitForFunction(r=>new RegExp(r).test(document.querySelector('#notice').textContent)&&!document.querySelector('#notice').hidden,re.source,{timeout:30000});
  const savePdf=async(trigger,name)=>{const [d]=await Promise.all([page.waitForEvent('download'),trigger()]);await d.saveAs(outDir+'/'+name);return outDir+'/'+name;};

  // 1. Login screen + first admin
  await page.goto(url);await page.waitForSelector('#authForm');
  check('First Admin Setup screen when no users',/First Admin Setup/.test(await page.textContent('#authScreen')));
  check('App hidden before login',await page.$eval('main',m=>getComputedStyle(m).display==='none'));
  check('API refuses without login (401)',(await api('state')).status===401);
  await page.fill('#authEmp',ADMIN.emp_id.toLowerCase());await page.fill('#authName',ADMIN.name);await page.fill('#authPassword',ADMIN.password);await page.fill('#authPassword2',ADMIN.password);await page.click('#authForm button');
  await page.waitForSelector('#logoutBtn');
  check('Admin logged in; Admin tab visible',(await page.textContent('#userBox')).includes('ADM001')&&await page.isVisible('nav button[data-page="admin"]'));
  let st=(await api('state')).body.state;check('Earlier Set keeps a blank owner (shared)',st.owner===''&&!st.readOnly&&/No owner/.test(await page.textContent('.set-state')));
  const sharedId=st.id;
  check('Sidebar label is Section/RTN ML',(await page.textContent('nav button[data-page="handover"]')).trim()==='Section/RTN ML');
  // the admin's own Set (another date) with data
  st=(await api('new',{date:'2030-06-01',name:'ADMIN SET',source:sharedId})).body;
  await api('mutate',{op:'add',id:st.id,rev:st.rev,rows:[{scope:'mms',office:'o1',type:'t11',closed:'Kozhikode PH',number:'ADM1234567890',qty:1},{scope:'mms',office:'o22',type:'t12',closed:'ICH Tirur',number:'',qty:3}]});

  // 2. Admin panel: add user, audit
  await page.click('nav button[data-page="admin"]');await page.waitForSelector('#addUserForm');
  await page.fill('#nuEmp',USER.emp_id);await page.fill('#nuName',USER.name);await page.fill('#nuPassword',USER.password);await page.click('#addUserForm button');await waitNotice(/User added/);
  await page.waitForFunction(()=>document.querySelector('#view').textContent.includes('EMP2001'),null,{timeout:10000}).catch(()=>{});check('Admin adds a user',(await page.textContent('#view')).includes('EMP2001'));
  const users=(await api('users')).body;check('Password stored only as hash',!JSON.stringify(users).includes(USER.password));
  const raw=execFileSync('python3',['-c',"import sqlite3,sys;print('\\n'.join('%s|%s'%r for r in sqlite3.connect(sys.argv[1]).execute('SELECT hash,iterations FROM users')))",(fs.existsSync(data+'/mail-manager-v3.sqlite')?data+'/mail-manager-v3.sqlite':data+'/mail-manager.sqlite')],{encoding:'utf8'});check('PBKDF2 hash in SQLite, no plain text',!raw.includes(USER.password)&&/\|200000/.test(raw));
  await page.screenshot({path:outDir+'/admin_users.png',fullPage:true});

  // 3. Log out, log in as user
  await page.click('#logoutBtn');await page.waitForSelector('#authForm');
  check('Logout returns to login',/Log in/.test(await page.textContent('#authScreen'))&&(await api('state')).status===401);
  await page.fill('#authEmp',USER.emp_id);await page.fill('#authPassword','wrong-pass');await page.click('#authForm button');await page.waitForSelector('#authError:not([hidden])');
  check('Wrong password refused',/incorrect/.test(await page.textContent('#authError')));
  await page.fill('#authPassword',USER.password);await page.click('#authForm button');await page.waitForSelector('#logoutBtn');
  check('User login; Admin tab hidden',!(await page.isVisible('nav button[data-page="admin"]')));
  check('Admin-only API refused for user (403)',(await api('users')).status===403&&(await api('audit')).status===403);

  // 4. Shared (blank owner) Set: user may edit, only admin may delete
  let sh=(await api('state',{id:sharedId})).body.state;
  check('Shared Set editable by user',!sh.readOnly&&(await api('mutate',{op:'add',id:sh.id,rev:sh.rev,rows:[{scope:'mms',office:'o2',type:'t11',closed:'Kozhikode PH',number:'SHR1234567890',qty:1}]})).status===200);
  sh=(await api('state',{id:sharedId})).body.state;
  const shDel=await api('mutate',{op:'trash',id:sh.id,rev:sh.rev});check('Shared Set: user cannot delete',shDel.status===403&&/no owner/.test(shDel.body.error));
  // Read only: admin's Set
  st=(await api('state')).body.state;
  check('Admin Set is read only for user',st.readOnly&&st.owner==='ADM001');
  await page.click('nav button[data-page="entry"]');await page.waitForSelector('.lockedbanner');
  check('Read-only banner shows owner',/Owner: ADM001 — read only/.test(await page.textContent('.lockedbanner')));
  check('Edit controls disabled',await page.$eval('#entryForm button.primary',b=>b.disabled));
  const deny=await api('mutate',{op:'add',id:st.id,rev:st.rev,rows:[{scope:'mms',office:'o1',type:'t11',closed:'X',number:'USR1234567890',qty:1}]});
  check('Server refuses edit of another user\'s Set (403)',deny.status===403&&/Read only/.test(deny.body.error));
  check('Server refuses delete of another user\'s Set',(await api('mutate',{op:'trash',id:st.id,rev:st.rev})).status===403);
  await page.screenshot({path:outDir+'/readonly.png',fullPage:true});
  // user can still print the admin's Set
  await page.click('nav button[data-page="review"]');await page.waitForSelector('[data-generate]');
  const mmsPdf=await savePdf(async()=>{await page.click('[data-generate^="mms:"]');await page.waitForSelector('#savePDFFile',{timeout:60000});await page.click('#savePDFFile');},'MMS_Mail_List_v230.pdf');await page.click('#closeModal');
  check('Read-only user can generate/print MMS Mail List',fs.statSync(mmsPdf).size>1000);

  // 5. One Set per date
  await page.click('.overflow-menu summary');await page.click('#newSet');await page.waitForSelector('#newForm');
  await page.fill('#newDate',st.date);await page.fill('#newName','SET 2B');await page.click('#newForm button.primary');
  await page.waitForFunction(()=>/Only one Set is allowed/.test(document.querySelector('#modalNotice').textContent));
  check('Second Set on the same date refused (with owner)',/owner: ADM001/.test(await page.textContent('#modalNotice')));
  await page.fill('#newDate','2030-06-03');await page.click('#newForm button.primary');
  await page.waitForFunction(()=>/2030|Jun/.test(document.querySelector('.set-date').textContent)&&document.querySelector('.set-state').textContent.includes('EMP2001'),null,{timeout:15000});
  st=(await api('state')).body.state;check('User creates own Set on a new date (owner EMP2001, editable)',st.owner==='EMP2001'&&!st.readOnly&&st.date==='2030-06-03');
  const add=await api('mutate',{op:'add',id:st.id,rev:st.rev,rows:[{scope:'mms',office:'o3',type:'t11',closed:'Kozhikode PH',number:'USR1234567890',qty:1},{scope:'mms',office:'o3',type:'t11',closed:'Kozhikode PH',number:'',qty:4}]});
  check('User edits own Set',add.status===200);st=add.body.state;
  // Lock own set; reopen needs admin
  await api('mutate',{op:'lock',id:st.id,rev:st.rev});st=(await api('state')).body.state;
  check('User cannot reopen a locked Set (admin only)',(await api('mutate',{op:'unlock',id:st.id,rev:st.rev})).status===403);

  // 6. Master data: severe warning + password (user switches back to unlocked work: admin unlocks later)
  await page.evaluate(()=>location.reload());await page.waitForSelector('#logoutBtn');
  await page.click('#logoutBtn');await page.waitForSelector('#authForm');await page.fill('#authEmp',ADMIN.emp_id);await page.fill('#authPassword',ADMIN.password);await page.click('#authForm button');await page.waitForSelector('#logoutBtn');
  st=(await api('state')).body.state;
  check('Admin can see user Set as editable',st.owner==='EMP2001'&&!st.readOnly);
  check('Admin reopens user Set',(await api('mutate',{op:'unlock',id:st.id,rev:st.rev})).status===200);
  await page.click('#logoutBtn');await page.waitForSelector('#authForm');await page.fill('#authEmp',USER.emp_id);await page.fill('#authPassword',USER.password);await page.click('#authForm button');await page.waitForSelector('#logoutBtn');
  await page.click('nav button[data-page="settings"]');await page.waitForSelector('#addOffice');
  await page.click('#addOffice');await page.fill('#masterName','Tirur Town SO');await page.click('#masterForm button.primary');
  await page.waitForSelector('#masterConfirmForm');await page.screenshot({path:outDir+'/master_warning.png'});
  check('Severe warning shown (Malayalam text)',/master data മാറ്റമാണ്/.test(await page.textContent('.severe-warning')));
  check('Confirm disabled until "I understand"',await page.$eval('#mcConfirm',b=>b.disabled));
  await page.fill('#mcEmp',USER.emp_id);await page.fill('#mcPassword','bad-password');await page.check('#mcUnderstand');await page.click('#mcConfirm');
  await page.waitForFunction(()=>/incorrect/.test(document.querySelector('#modalNotice').textContent));
  check('Wrong password keeps the change unsaved',!(await api('state')).body.state.offices.some(o=>o.name==='Tirur Town SO'));
  await page.fill('#mcPassword',USER.password);await page.click('#mcConfirm');await waitNotice(/Settings saved/);
  check('Correct password saves the master change',(await api('state')).body.state.offices.some(o=>o.name==='Tirur Town SO'));
  st=(await api('state')).body.state;const raw2=await api('mutate',{op:'masters',id:st.id,rev:st.rev,config:{routes:st.routes,offices:st.offices,types:st.types,destinations:st.destinations,aliases:st.aliases}});
  check('Server refuses master change without password',raw2.status===403);

  // 7. Receipts (two sides) and the four abstracts
  await page.click('nav button[data-page="abstract"]');await page.click('[data-abstract-tab="mmsReceipt"]');await page.click('#view [data-go="receipt"]');await page.waitForSelector('#receiptForm');
  for(const [side,from,type,n] of [['mms','Kozhikode PH','PL','12'],['mms','Ernakulam NSH','L','3'],['section','MA Tirur RMS/2A','PL','7'],['section','RTN Kozhikode','SPD','2']]){
    await page.selectOption('#receiptSide',side);await page.fill('#receiptFrom',from);const tv=await page.$eval('#receiptType',(s,t)=>[...s.options].find(o=>o.textContent===t).value,type);await page.selectOption('#receiptType',tv);await page.fill('#receiptQty',n);await page.click('#receiptForm button.primary');await page.waitForTimeout(400);
  }
  st=(await api('state')).body.state;check('Receipts saved with side',st.extras.receipts.filter(r=>r.side==='mms').length===2&&st.extras.receipts.filter(r=>r.side==='section').length===2);
  // handover data for the despatch abstract
  st=(await api('state')).body.state;await api('mutate',{op:'add',id:st.id,rev:st.rev,rows:[{scope:'2A',office:'o5',type:'t11',closed:'Kozhikode PH',number:'',qty:2}]});
  st=(await api('state')).body.state;await api('mutate',{op:'ml',id:st.id,rev:st.rev,scope:'2A',from_office:'Tirur RMS L2U',to_office:'MA Tirur RMS/2A',mls:2,bags:5});
  await page.reload();await page.waitForSelector('#logoutBtn');
  await page.click('nav button[data-page="abstract"]');
  const tabs=await page.$$eval('[data-abstract-tab]',b=>b.map(x=>x.textContent));check('Abstract page has 4 sections',tabs.join('|')==='MMS Receipt|Section / RTN Receipt|MMS Despatch|Handover ML Despatch',tabs.join('|'));
  const expect={mmsReceipt:[/Receipt Abstract - MMS Side/,/Kozhikode PH\s+12\s+0\s+12/,/TOTAL\s+12\s+3\s+15/],sectionReceipt:[/Receipt Abstract - Section \/ RTN/,/MA Tirur RMS\/2A\s+7\s+0\s+7/,/TOTAL\s+7\s+2\s+9/],
    mmsDespatch:[/MMS Despatch Abstract/,/MANIMOOLY\s+5\s+5/,/GRAND TOTAL\s+5\s+5/],handoverDespatch:[/Handover MLs Despatch Abstract/,/MA Tirur RMS\/2A \(Section\)\s+2\s+2\s+2\s+5\s+7/,/GRAND TOTAL\s+2\s+2\s+2\s+5\s+7/]};
  for(const k of Object.keys(expect)){
    await page.click(`[data-abstract-tab="${k}"]`);await page.waitForTimeout(200);
    const f=await savePdf(async()=>{await page.click('#printAbstract');await page.waitForSelector('#abstractDownload');await page.click('#abstractDownload');},'Abstract_'+k+'.pdf');await page.click('#closeModal');
    const t=pdfText(f).replace(/[ \t]+/g,' ');fs.writeFileSync(f+'.txt',t);
    check('Abstract PDF '+k+' content and totals',expect[k].every(re=>re.test(t)),expect[k].filter(re=>!re.test(t)).join(' '));
  }
  await page.click('[data-abstract-tab="sectionReceipt"]');await page.screenshot({path:outDir+'/abstract_section.png',fullPage:true});

  // 8. Handover PDF title / header, MMS PDF fonts
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('#handoverPDF');
  check('User sees no + Add Default / Remove (admin only)',!(await page.$('#addDefaultML'))&&!(await page.$('#addDefaultBag'))&&!(await page.$('[data-remove-default]')));
  st=(await api('state')).body.state;check('Server refuses default entry from user',(await api('mutate',{op:'handoverDefault',id:st.id,rev:st.rev,operation:'add',kind:'ml',scope:'2A',from_office:'A',to_office:'B'})).status===403);
  await page.waitForTimeout(600);
  const usage=(await api('from-usage',{scope:'2A'})).body.map(x=>x.name),opts=await page.$$eval('#fromList option',o=>o.map(x=>x.value));
  check('From suggestions: most used for this destination first',usage.length>0&&JSON.stringify(opts.slice(0,usage.length))===JSON.stringify(usage),JSON.stringify({usage,first:opts.slice(0,4)}));
  const ho=await savePdf(async()=>{await page.click('#handoverPDF');await page.waitForSelector('#savePDFFile',{timeout:60000});await page.click('#savePDFFile');},'Handover_Mail_List_v230.pdf');await page.click('#closeModal');
  const hot=pdfText(ho);
  check('Handover PDF title "Mail List"',/\n\s*Mail List\n/.test(hot)&&!/Handover Mail List/.test(hot));
  check('Loose table: Bag Type before Bag Numbers; Prepared By / Received By',/Closed By\s+To Office\s+No\. of\s+Bag Type\s+Bag Numbers/.test(hot)&&/Prepared By/.test(hot)&&!/Handed Over By/.test(hot));
  check('No Loose/MLs/Total lines under the header; totals at end',!/Loose Bags : \d+\s+MLs : /.test(hot)&&/Total Bags Handed Over : 7/.test(hot)&&hot.indexOf('Total Bags Handed Over')>hot.indexOf('Mail Lists Handed Over'));
  for(const [f,label] of [[ho,'Handover'],[mmsPdf,'MMS Mail List']]){const ff=fonts(f);check(label+' PDF uses Helvetica-Bold only',/Helvetica-Bold/.test(ff)&&!/Helvetica\s+Type 1/.test(ff.replace(/Helvetica-Bold/g,'')),ff.split('\n').slice(2).join(';'));}

  // 9. Sorter PDFs: handover style, two-column count report
  await page.click('nav button[data-page="sorter"]');await page.waitForSelector('#sorterAdd');
  await page.setInputFiles('#sorterFilesInput',[samples+'/BagReceive_Sample_A.xlsx',samples+'/BagReceive_Sample_B.xlsx',samples+'/Regular_Mail_List_Sample.pdf']);
  await page.waitForFunction(()=>/Saved \d+ source rows/.test(document.querySelector('#notice').textContent),null,{timeout:30000});
  const cnt=await savePdf(async()=>{await page.click('#sorterCount');await page.waitForSelector('#sorterDownloadPDF',{timeout:60000});await page.click('#sorterDownloadPDF');},'Sorter_Count_2col.pdf');await page.click('#closeModal');await page.waitForFunction(()=>document.querySelector('#overlay').hidden);
  const ct=pdfText(cnt);fs.writeFileSync(cnt+'.txt',ct);
  check('Count report: content continues in the right-hand column',/^ {30,}GRAND TOTAL : 12 BAGS/m.test(ct));
  check('Count report totals',/GRAND TOTAL : 12 BAGS/.test(ct)&&/Handed Over By/.test(ct));
  await page.click('#sorterMail');await page.fill('#sorterMailForm [name=to]','Malappuram HO');
  const ml=await savePdf(async()=>{await page.click('#sorterMailForm button.primary');await page.waitForFunction(()=>document.querySelector('#dialogTitle')?.textContent==='PDF ready'&&document.querySelector('#sorterDownloadPDF'),null,{timeout:60000});await page.click('#sorterDownloadPDF');},'Sorter_Mail_List_v230.pdf');
  const mt=pdfText(ml);check('Sorter Mail List: handover style, all 12 bags',/Department of Posts, India/.test(mt)&&(mt.match(/[A-Z]{3}\d{10}/g)||[]).length===12&&/Total Bags : 12/.test(mt));
  for(const [f,label] of [[cnt,'Count report'],[ml,'Sorter Mail List']])check(label+' PDF uses Helvetica-Bold only',!/Helvetica\s+Type 1/.test(fonts(f).replace(/Helvetica-Bold/g,'')));
  await page.click('#closeModal');

  // 10. Activity log, disable user
  await page.click('#logoutBtn');await page.waitForSelector('#authForm');await page.fill('#authEmp',ADMIN.emp_id);await page.fill('#authPassword',ADMIN.password);await page.click('#authForm button');await page.waitForSelector('#logoutBtn');
  const log=(await api('audit')).body;
  check('Activity log: login, user add, set-new, MASTER change by EMP2001',['login','user-add','set-new'].every(a=>log.some(r=>r.action===a))&&log.some(r=>r.action==='MASTER-masters'&&r.emp_id==='EMP2001'));
  await page.click('nav button[data-page="admin"]');await page.click('[data-admin-tab="audit"]');await page.screenshot({path:outDir+'/admin_audit.png',fullPage:true});
  check('Cannot disable the last admin / self',(await api('users',{operation:'disable',emp_id:'ADM001'})).status===400);
  await api('users',{operation:'disable',emp_id:'EMP2001'});
  const ctx2=await browser.newContext();const p2=await ctx2.newPage();await p2.goto(url);await p2.waitForSelector('#authForm');await p2.fill('#authEmp',USER.emp_id);await p2.fill('#authPassword',USER.password);await p2.click('#authForm button');await p2.waitForSelector('#authError:not([hidden])');
  check('Disabled user cannot log in',/disabled|incorrect/.test(await p2.textContent('#authError')));
  check('No browser errors',!errors.length,errors.join(' | '));
  fs.writeFileSync(outDir+'/e2e_v230_results.json',JSON.stringify(results,null,1));
  await browser.close();proc.kill();const f=results.filter(r=>!r.pass);console.log(`\n${results.length-f.length}/${results.length} passed`);process.exitCode=f.length?1:0;
})().catch(async e=>{console.error(e.message.split('\n')[0]);try{console.log('NOTICE:',await globalThis.__p.textContent('#notice'),'| MODAL:',await globalThis.__p.textContent('#modalBody'));}catch{}process.exit(1);});
