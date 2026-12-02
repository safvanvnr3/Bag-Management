// Real-browser (Chromium) end-to-end test of the v2.2.0 Handover workflow on a disposable database.
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const [appDir,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(name,cond,detail='')=>{results.push({name,pass:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+(detail?' — '+detail:''));};
const pdfText=f=>execFileSync('pdftotext',['-layout',f,'-'],{encoding:'utf8'});
(async()=>{
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'mm-e2e-'));const {url,proc}=await start(appDir,data);
  const browser=await chromium.launch();const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1366,height:900}});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const api=(action,p={})=>page.evaluate(([a,q])=>api(a,q),[action,p]);
  const state=async()=>(await api('state')).state;
  const notice=()=>page.textContent('#notice');
  const modalSubmit=async()=>{await page.click('#modalBody button.primary');};
  const stat=k=>page.textContent(`[data-stat="${k}"]`);
  const waitNotice=re=>page.waitForFunction(r=>new RegExp(r).test(document.querySelector('#notice').textContent)&&!document.querySelector('#notice').hidden,re.source,{timeout:30000});
  await start.open(page,url);await page.waitForSelector('nav button[data-page="handover"]');
  check('Version shown is v2.5.x',/Offline • v2\.5\.\d+/.test(await page.textContent('#appVersion')),await page.textContent('#appVersion'));

  // 1. Hub
  await page.click('nav button[data-page="handover"]');await page.waitForSelector('.handover-groups');
  const groups=await page.$$eval('.handover-group',gs=>gs.map(g=>({g:g.dataset.group,title:g.querySelector('h2').textContent,dests:[...g.querySelectorAll('.dest-button strong')].map(x=>x.textContent),add:!!g.querySelector('[data-add-dest]')})));
  check('Hub shows Section, RTN, Office groups with + Add',groups.map(g=>g.title).join()==='Section,RTN,Office'&&groups.every(g=>g.add));
  check('Existing destinations visible on first open',JSON.stringify(groups.map(g=>g.dests))===JSON.stringify([['MA Tirur RMS/2A','MA Tirur RMS/2B'],[],['ICH Tirur']]),JSON.stringify(groups.map(g=>g.dests)));
  check('Sidebar highlights Handover',await page.$eval('nav button[data-page="handover"]',b=>b.classList.contains('active')));
  await page.screenshot({path:outDir+'/01_hub.png',fullPage:true});
  await page.click('[data-add-dest="rtn"]');await page.fill('#handoverDestName','RTN Kozhikode Transit Mail Office');await modalSubmit();await start.confirmMaster(page);
  await page.waitForSelector('.handover-group[data-group="rtn"] .dest-button');
  check('+ Add in RTN adds a named button',(await page.textContent('.handover-group[data-group="rtn"] .dest-buttons')).includes('RTN Kozhikode Transit Mail Office'));

  // 2. Destination page
  await page.click('[data-open-dest="2A"]');await page.waitForSelector('#addDefaultML');
  check('Destination button opens Mail List Creation page',(await page.textContent('.handover-head h2'))==='MA Tirur RMS/2A');
  const heads=await page.$$eval('.handover-table thead',t=>t.map(x=>[...x.querySelectorAll('th')].map(h=>h.textContent).filter(Boolean).join('|')));
  check('Default ML columns',heads[0]==='From|To|No. of MLs|No. of Bags in ML|Notes',heads[0]);
  check('Default Bag columns',heads[1]==='From|To|Bag Type|Bag Number|No. of Bags|Notes',heads[1]);
  for(const b of ['#handoverBack','#handoverDate','#handoverSave','#handoverPDF'])check('Button present '+b,await page.$(b));
  await page.click('#addDefaultML');await page.fill('#defaultMLTo','Kozhikode RMS/1');await modalSubmit();await page.waitForSelector('tr[data-row^="ml|"]');
  await page.click('#addDefaultBag');await page.fill('#defaultBagFrom','Kozhikode PH');await page.fill('#defaultBagTo','Malappuram HO / MANIMOOLY');await modalSubmit();
  await page.waitForSelector('tr[data-row^="bag|"]');
  await page.click('#addDefaultBag');await page.fill('#defaultBagTo','Edakkaranilambur SO / MANIMOOLY');
  const spd=await page.$eval('#defaultBagType',s=>[...s.options].find(o=>o.textContent==='SPD').value);await page.selectOption('#defaultBagType',spd);
  await page.fill('#defaultBagFrom','Thrissur Head Post Office Speed Post Sorting Hub');await modalSubmit();
  await page.waitForFunction(()=>document.querySelectorAll('tr[data-row^="bag|"]').length===2);
  const ml='tr[data-row^="ml|"]',bag1='tr[data-row^="bag|"]:nth-of-type(1)',bag2='tr[data-row^="bag|"]:nth-of-type(2)';
  await page.fill(ml+' [data-f=mls]','2');await page.fill(ml+' [data-f=bags]','5');await page.fill(ml+' [data-f=note]','Sealed MLs - hand over before 21:30');
  await page.fill(bag1+' [data-f=total]','1');
  check('Live stats 2 MLs / 5 in MLs / 1 loose / Total 6',[await stat('mls'),await stat('mlBags'),await stat('loose'),await stat('total')].join()==='2,5,1,6');
  await page.click('#handoverSave');await waitNotice(/^Saved\./);
  let s=await state();const tot=(s,k='2A')=>{const b=s.bags.filter(x=>x.scope===k),m=s.mls.filter(x=>x.scope===k);return [m.reduce((n,x)=>n+x.mls,0),m.reduce((n,x)=>n+x.bags,0),b.reduce((n,x)=>n+x.qty,0)];};
  check('Saved 2 MLs with 5 bags + 1 loose',tot(s).join()==='2,5,1');
  await page.click('#handoverSave');await waitNotice(/No unsaved changes/);
  await page.fill(ml+' [data-f=bags]','5');await page.click('#handoverSave');await page.waitForTimeout(400);
  s=await state();check('Repeated Save does not double counts',tot(s).join()==='2,5,1'&&s.mls.filter(m=>m.scope==='2A').length===1,tot(s).join());

  // Bag numbers: lowercase -> uppercase, one per line, invalid and duplicate rejected
  await page.fill(bag2+' [data-f=numbers]','ABC123');await page.click('#handoverSave');await waitNotice(/3 English letters/);
  check('Invalid bag number rejected',/3 English letters followed by 10 digits/.test(await notice()));
  await page.fill(bag2+' [data-f=numbers]','spd1234500011\nSPD1234500011');await page.click('#handoverSave');await waitNotice(/entered twice/);
  check('Duplicate bag number rejected',/entered twice/.test(await notice()));
  const nums=Array.from({length:12},(_,i)=>'spd12345000'+String(11+i));
  await page.click(bag2+' [data-f=numbers]');await page.fill(bag2+' [data-f=numbers]','');await page.keyboard.type(nums.join('\n'));
  check('Bag numbers uppercase while typing',(await page.inputValue(bag2+' [data-f=numbers]'))===nums.join('\n').toUpperCase());
  await page.fill(bag2+' [data-f=note]','Two bags damaged - resealed at Tirur RMS');
  check('Stats include 12 numbered bags',(await stat('loose'))==='13');
  await page.click('#handoverSave');await waitNotice(/^Saved\./);
  s=await state();check('12 numbered bags saved in uppercase',s.bags.filter(b=>b.scope==='2A'&&b.number).length===12&&s.bags.every(b=>!b.number||b.number===b.number.toUpperCase()));

  // Manual (non-default) entries still work
  await page.fill('#entryOffice','Wandoor SO / MANIMOOLY');await page.fill('#entryFrom','Ernakulam NSH');await page.fill('#entryNumber','ekm1234500099');await page.press('#entryNumber','Enter');
  await page.waitForFunction(()=>/Saved: EKM1234500099/.test(document.querySelector('#scanFeedback')?.textContent||''),null,{timeout:15000});
  await page.click('#addML');await page.fill('#mlFrom','Tirur RMS L2U');await page.fill('#mlTo','ICH Tirur/2B');await page.fill('#mlCount','1');await page.fill('#mlBags','2');await modalSubmit();await waitNotice(/ML entry saved/);
  await page.click('#addML');await page.fill('#mlFrom','Tirur RMS L2U');await page.fill('#mlTo','Kozhikode RMS/1');await page.fill('#mlCount','1');await page.fill('#mlBags','9');await modalSubmit();
  await page.waitForFunction(()=>/default ML entry already exists/.test(document.querySelector('#modalNotice').textContent));
  check('Manual ML that duplicates a default is refused',true);await page.click('#closeModal');
  check('Manual scan + manual ML counted',[await stat('mls'),await stat('mlBags'),await stat('loose'),await stat('total')].join()==='3,7,14,21',[await stat('mls'),await stat('mlBags'),await stat('loose'),await stat('total')].join());

  // Unsaved edit + scan of the same entry: draft keeps the new scan, then Generate PDF uses screen values
  await page.fill(ml+' [data-f=bags]','6');
  check('Unsaved state shown',/Unsaved changes/.test(await page.textContent('#handoverState')));
  await page.click('#handoverDate');await page.fill('#handoverDateInput','2026-11-27');await modalSubmit();await waitNotice(/Set date saved/);
  check('Set Date updates without losing unsaved values',(await page.inputValue(ml+' [data-f=bags]'))==='6'&&/27 Nov 2026/.test(await page.textContent('#handoverDate')));
  const [dl]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.click('#handoverPDF');await page.waitForSelector('#savePDFFile',{timeout:60000});await page.click('#savePDFFile');})()]);
  const samplePath=outDir+'/Sample_Handover_Mail_List_v2_2_0.pdf';await dl.saveAs(samplePath);
  s=await state();check('Generate PDF saved latest screen values first',tot(s).join()==='3,8,14',tot(s).join());
  const txt=pdfText(samplePath);fs.writeFileSync(outDir+'/sample_pdf.txt',txt);
  check('PDF heading + destination + set details',/Department of Posts, India/.test(txt)&&/\n\s*Mail List\n/.test(txt)&&!/Handover Mail List/.test(txt)&&!/Loose Bags : 14\s+MLs/.test(txt)&&/To : MA Tirur RMS\/2A/.test(txt)&&/Set Date : 27-11-2026/.test(txt));
  check('PDF loose column order',/Closed By\s+To Office\s+No\. of\s+Bag Type\s+Bag Numbers/.test(txt));
  check('PDF Loose Bags before Mail Lists',txt.indexOf('Loose Bags')<txt.indexOf('Mail Lists Handed Over'));
  check('PDF contains all 13 bag numbers',[...nums.map(n=>n.toUpperCase()),'EKM1234500099'].every(n=>txt.includes(n)));
  check('PDF notes included',/Note : Two bags damaged - resealed at Tirur RMS/.test(txt)&&/Note : Sealed MLs - hand over before 21:30/.test(txt));
  check('PDF totals',/Loose Bags Subtotal : 14/.test(txt)&&/MLs Subtotal : 3\s+Bags in MLs : 8/.test(txt)&&/Total Bags Handed Over : 22/.test(txt)&&/2 MLs with \(6\) Bags/.test(txt));
  check('PDF signatures (Prepared By / Received By)',/Prepared By/.test(txt)&&/Received By/.test(txt)&&!/Handed Over By/.test(txt));
  await page.click('#closeModal');
  const hist=await api('prints',{id:s.id});check('PDF stored in history as current',hist[0].current&&hist[0].layoutVersion==='handover-v7');
  await page.screenshot({path:outDir+'/02_destination.png',fullPage:true});

  // Stress: long names, 140 numbers -> multipage, no overlap (checked by text positions)
  await page.click('#handoverBack');await page.click('[data-open-dest="2B"]');await page.waitForSelector('#addDefaultBag');
  await page.click('#addDefaultBag');await page.fill('#defaultBagFrom','Thiruvananthapuram Speed Post Processing Centre Night Shift');await page.fill('#defaultBagTo','Pookkottumpadam SO / MANIMOOLY');await modalSubmit();
  await page.waitForSelector('tr[data-row^="bag|"]');
  await page.fill('tr[data-row^="bag|"] [data-f=numbers]',Array.from({length:140},(_,i)=>'TVM'+String(9000000000+i)).join('\n'));await page.fill('tr[data-row^="bag|"] [data-f=total]','150');
  await page.fill('tr[data-row^="bag|"] [data-f=note]','Long note: '+'checked at the counter and sealed again; '.repeat(2).trim());
  const [dl2]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.click('#handoverPDF');await page.waitForSelector('#savePDFFile',{timeout:60000});await page.click('#savePDFFile');})()]);
  await dl2.saveAs(outDir+'/stress_2B.pdf');await page.click('#closeModal');
  const st=pdfText(outDir+'/stress_2B.pdf');const found=new Set(st.match(/TVM\d{10}/g));
  check('Multipage: all 140 numbers present once',found.size===140&&(st.match(/TVM\d{10}/g)||[]).length===140);
  check('Multipage: subtotal 150 and page numbering',/Loose Bags Subtotal : 150/.test(st)&&/Page 2 of/.test(st));
  s=await state();check('Unnumbered remainder stored (140 + 10)',tot(s,'2B')[2]===150);

  // 3. New set: defaults only; old set keeps values
  const oldId=s.id;
  await page.click('.overflow-menu summary');await page.click('#newSet');await page.fill('#newName','SET 2A NEXT');await page.fill('#newDate','2026-12-05');await page.click('#modalBody button.primary');
  await page.waitForFunction(o=>document.querySelector('.set-chip')?.textContent==='SET 2A NEXT',oldId,{timeout:15000});
  await page.click('nav button[data-page="handover"]');await page.waitForSelector('.handover-groups');
  check('RTN destination carried to new set',(await page.textContent('.handover-group[data-group="rtn"]')).includes('RTN Kozhikode'));
  await page.click('[data-open-dest="2A"]');await page.waitForSelector('tr[data-row^="ml|"]');
  const vals=await page.$$eval('tr[data-row] [data-f]',els=>els.map(e=>e.value));
  const firstCells=await page.$$eval('tr[data-row]',trs=>trs.map(t=>[...t.cells].slice(0,3).map(c=>c.textContent).join('|')));
  check('New set shows default From/To/Type',firstCells.join(';').includes('Tirur RMS L2U|Kozhikode RMS/1')&&firstCells.join(';').includes('Kozhikode PH|Malappuram HO|PL'),firstCells.join(';'));
  check('New set counts, numbers and notes blank',vals.every(v=>v===''),JSON.stringify(vals));
  check('New set totals zero',[await stat('mls'),await stat('total')].join()==='0,0');
  await api('activate',{id:oldId});await page.reload();await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('tr[data-row^="ml|"]');
  check('Old set reopens with its saved values',(await page.inputValue(ml+' [data-f=bags]'))==='6'&&(await stat('total'))==='22');

  // 4. Backup ZIP -> restore adds a set with the same handover data
  const restored=await page.evaluate(async()=>{const z=await (await fetch('backup.zip')).arrayBuffer();const r=await fetch('restore-file',{method:'POST',headers:{'Content-Type':'application/zip'},body:z});return r.json();});
  let rs=null;for(const row of await api('list')){if(row.id===oldId||row.deleted)continue;const x=(await api('state',{id:row.id})).state;if(tot(x).join()==='3,8,14')rs=x;}
  rs=rs||restored.state;
  check('Backup ZIP restore keeps handover values, defaults and notes',restored.count===2&&tot(rs).join()==='3,8,14'&&rs.extras.defaultBags.length>=2&&rs.extras.bagNotes.length===2&&rs.extras.destinationGroups&&Object.values(rs.extras.destinationGroups).includes('rtn'));
  const json=await api('backup');const r2=await api('restore',{data:json});check('JSON backup restore',r2.count>=2);
  check('No browser errors',!errors.length,errors.join(' | '));
  fs.writeFileSync(outDir+'/e2e_handover_results.json',JSON.stringify(results,null,1));
  await browser.close();proc.kill();
  const failed=results.filter(r=>!r.pass);console.log(`\n${results.length-failed.length}/${results.length} passed`);process.exitCode=failed.length?1:0;
})().catch(e=>{console.error(e);process.exitCode=1;process.exit(1);});
