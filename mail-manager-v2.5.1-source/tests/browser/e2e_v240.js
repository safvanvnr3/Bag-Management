// v2.4.0 in Chromium: reorder Default entries (▲▼ and drag) with unsaved values, PDF order, user view,
// abstract PDF with many bag types (fixed From office column).
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const [appDir,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
const pdfText=f=>execFileSync('pdftotext',['-layout',f,'-'],{encoding:'utf8'});
(async()=>{
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'v240-'));const {url,proc}=await start(appDir,data);
  const browser=await chromium.launch();const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1400,height:950}});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const api=(a,p={})=>page.evaluate(async([a,q])=>{const r=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a,...q})});return {status:r.status,body:await r.json()};},[a,p]);
  const savePdf=async(trigger,name)=>{const [d]=await Promise.all([page.waitForEvent('download'),trigger()]);await d.saveAs(outDir+'/'+name);return outDir+'/'+name;};
  await start.open(page,url);
  check('Version label shown (v2.4.0 or later)',/v2\.([4-9]|\d\d)\.\d+/.test(await page.textContent('#appVersion')));
  // Many bag types (master change, confirmed) for the abstract check
  let s=(await api('state')).body.state;
  const extra=Array.from({length:18},(_,i)=>({id:'xt'+i,code:'EXT'+(i+1),label:'EXT'+(i+1),closed:'Kozhikode PH'}));
  check('18 extra bag types added (master change confirmed)',(await api('mutate',{op:'masters',id:s.id,rev:s.rev,config:{routes:s.routes,offices:s.offices,types:[...s.types,...extra],destinations:s.destinations,aliases:s.aliases},confirm:{...start.ADMIN,understood:true}})).status===200);
  await page.reload();await page.waitForSelector('#logoutBtn');
  // Defaults on 2A
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('#addDefaultBag');
  for(const o of ['Malappuram HO / MANIMOOLY','Wandoor SO / MANIMOOLY','Nilambur SO / MANIMOOLY']){await page.click('#addDefaultBag');await page.fill('#defaultBagFrom','Kozhikode PH');await page.fill('#defaultBagTo',o);await page.click('#modalBody button.primary');await page.waitForFunction(n=>document.querySelectorAll('tr[data-row^="bag|"]').length===n,['Malappuram HO / MANIMOOLY','Wandoor SO / MANIMOOLY','Nilambur SO / MANIMOOLY'].indexOf(o)+1);}
  for(const t of ['First ML','Second ML']){await page.click('#addDefaultML');await page.fill('#defaultMLTo',t);await page.click('#modalBody button.primary');await page.waitForFunction(t=>document.querySelector('#view').textContent.includes(t),t);}
  const bagOrder=()=>page.$$eval('tr[data-row^="bag|"]',r=>r.map(x=>x.cells[1].textContent));
  const mlOrder=()=>page.$$eval('tr[data-row^="ml|"]',r=>r.map(x=>x.cells[1].textContent));
  check('Order tools shown to admin (▲ ▼ ⠿)',(await page.$$('[data-move]')).length===10&&(await page.$$('[data-drag]')).length===5);
  // unsaved values in Malappuram row, then reorder
  await page.fill('tr[data-row^="bag|"]:nth-of-type(1) [data-f=total]','4');
  await page.click('tr[data-row^="bag|"]:nth-of-type(1) [data-move$="|1"]');await page.waitForFunction(()=>/Order saved/.test(document.querySelector('#notice').textContent));
  check('▼ moves Malappuram down',JSON.stringify(await bagOrder())===JSON.stringify(['Wandoor SO','Malappuram HO','Nilambur SO']),JSON.stringify(await bagOrder()));
  check('Unsaved value kept after reorder',(await page.inputValue('tr[data-row^="bag|"]:nth-of-type(2) [data-f=total]'))==='4');
  // drag Nilambur above Wandoor
  const src=await page.$('tr[data-row^="bag|"]:nth-of-type(3) [data-drag]'),dst=await page.$('tr[data-row^="bag|"]:nth-of-type(1)');
  const sb=await src.boundingBox(),db=await dst.boundingBox();
  await page.mouse.move(sb.x+sb.width/2,sb.y+sb.height/2);await page.mouse.down();await page.mouse.move(db.x+40,db.y+5,{steps:8});await page.mouse.move(db.x+40,db.y+4,{steps:2});await page.mouse.up();
  await page.waitForFunction(()=>document.querySelector('tr[data-row^="bag|"]').cells[1].textContent==='Nilambur SO',null,{timeout:5000}).catch(()=>{});
  let order=await bagOrder();
  if(order[0]!=='Nilambur SO'){ // Playwright mouse drag may not fire HTML5 DnD; use its dragTo helper
    await page.dragAndDrop('tr[data-row^="bag|"]:nth-of-type(3) [data-drag]','tr[data-row^="bag|"]:nth-of-type(1)',{targetPosition:{x:40,y:3}});
    await page.waitForFunction(()=>document.querySelector('tr[data-row^="bag|"]').cells[1].textContent==='Nilambur SO',null,{timeout:5000}).catch(()=>{});order=await bagOrder();
  }
  check('Drag and drop puts Nilambur first',JSON.stringify(order)===JSON.stringify(['Nilambur SO','Wandoor SO','Malappuram HO']),JSON.stringify(order));
  await page.click('tr[data-row^="ml|"]:nth-of-type(2) [data-move$="|-1"]');await page.waitForFunction(()=>document.querySelector('tr[data-row^="ml|"]').cells[1].textContent==='Second ML');
  check('▲ moves Second ML to the top',JSON.stringify(await mlOrder())===JSON.stringify(['Second ML','First ML']));
  // fill counts and generate PDF
  for(let i=1;i<=3;i++)await page.fill(`tr[data-row^="bag|"]:nth-of-type(${i}) [data-f=total]`,String(i));
  for(let i=1;i<=2;i++){await page.fill(`tr[data-row^="ml|"]:nth-of-type(${i}) [data-f=mls]`,'1');await page.fill(`tr[data-row^="ml|"]:nth-of-type(${i}) [data-f=bags]`,String(i+4));}
  await page.fill('#entryOffice','Kodurmalabar SO / MANIMOOLY');await page.selectOption('#entryMode','manual');await page.fill('#entryFrom','Kozhikode PH');await page.fill('#entryQty','7');await page.click('#entryForm button.primary');
  await page.waitForFunction(()=>/Saved: 7 bags/.test(document.querySelector('#scanFeedback')?.textContent||''));
  const pdf=await savePdf(async()=>{await page.click('#handoverPDF');await page.waitForSelector('#savePDFFile',{timeout:60000});await page.click('#savePDFFile');},'order.pdf');await page.click('#closeModal');
  const t=pdfText(pdf);const pos=x=>t.indexOf(x);
  check('PDF loose bags follow default order, then other entries',pos('Nilambur SO')<pos('Wandoor SO')&&pos('Wandoor SO')<pos('Malappuram HO')&&pos('Malappuram HO')<pos('Kodurmalabar SO'),[pos('Nilambur SO'),pos('Wandoor SO'),pos('Malappuram HO'),pos('Kodurmalabar SO')].join(','));
  check('PDF MLs follow default order',pos('Second ML')<pos('First ML'));
  // New set carries the order
  await page.click('.overflow-menu summary');await page.click('#newSet');await page.fill('#newDate','2027-01-05');await page.click('#newForm button.primary');await page.waitForFunction(()=>/Jan 2027/.test(document.querySelector('.set-date').textContent));
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('tr[data-row^="bag|"]');
  check('New Set keeps the order',JSON.stringify(await bagOrder())===JSON.stringify(['Nilambur SO','Wandoor SO','Malappuram HO'])&&JSON.stringify(await mlOrder())===JSON.stringify(['Second ML','First ML']));
  // user: no order tools
  await api('users',{operation:'add',emp_id:'U9',name:'User',password:'userpass9',role:'user'});
  await page.click('#logoutBtn');await page.waitForSelector('#authForm');await page.fill('#authEmp','U9');await page.fill('#authPassword','userpass9');await page.click('#authForm button');await page.waitForSelector('#logoutBtn');
  await page.click('nav button[data-page="handover"]');await page.click('[data-open-dest="2A"]');await page.waitForSelector('tr[data-row^="bag|"]');
  check('User sees no order tools',(await page.$$('[data-move],[data-drag]')).length===0);
  s=(await api('state')).body.state;check('Server refuses reorder by user',(await api('mutate',{op:'handoverDefault',id:s.id,rev:s.rev,operation:'order',kind:'ml',scope:'2A',ids:s.extras.defaultMLs.map(d=>d.id).reverse()})).status===403);
  // Abstract with many bag types: user owns nothing here; shared set? new set belongs to admin -> use receipt on own set
  await page.click('.overflow-menu summary');await page.click('#newSet');await page.fill('#newDate','2027-01-06');await page.click('#newForm button.primary');await page.waitForFunction(()=>/6 Jan 2027/.test(document.querySelector('.set-date').textContent));
  s=(await api('state')).body.state;
  const receipts=[];let i=0;const LONG='Thiruvananthapuram Speed Post Hub';
  for(const t of s.types)receipts.push({id:'rc'+(i++),from:LONG,type:t.id,qty:1,side:'mms'});
  receipts.push({id:'rcx',from:'Kozhikode PH',type:s.types[0].id,qty:5,side:'mms'});
  await api('mutate',{op:'extras',id:s.id,rev:s.rev,extras:{...s.extras,receipts}});
  await page.reload();await page.waitForSelector('#logoutBtn');
  await page.click('nav button[data-page="abstract"]');await page.click('[data-abstract-tab="mmsReceipt"]');
  const ab=await savePdf(async()=>{await page.click('#printAbstract');await page.waitForSelector('#abstractDownload');await page.click('#abstractDownload');},'abstract_many_types.pdf');
  const at=pdfText(ab);const nTypes=s.types.length;
  const parts=(at.match(/Part \d+ of (\d+)/)||[0,1])[1];
  check(`Abstract with ${nTypes} bag types: long From office never wrapped (once per part)`,(at.match(new RegExp(LONG,'g'))||[]).length===Number(parts),'parts='+parts);
  check('Abstract: every bag type and the totals present',s.types.every(t=>at.includes(t.code))&&(at.match(/TOTAL/g)||[]).length>=Number(parts));
  execFileSync('pdftoppm',['-r','45','-png',ab,outDir+'/abstract']);
  check('No browser errors',!errors.length,errors.join(' | '));
  fs.writeFileSync(outDir+'/e2e_v240_results.json',JSON.stringify(results,null,1));
  await browser.close();proc.kill();const f=results.filter(r=>!r.pass);console.log(`\n${results.length-f.length}/${results.length} passed`);process.exitCode=f.length?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
