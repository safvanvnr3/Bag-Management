// v2.7.1: screenshots of the Clay theme (default) on the main pages; checks it is the default and that
// the earlier themes still apply. Usage: node shots_clay.js <appDir> <outDir>
const {chromium}=require('playwright');const start=require('./start_app');const fs=require('fs'),os=require('os'),path=require('path');
const [appDir,outDir]=process.argv.slice(2);fs.mkdirSync(outDir,{recursive:true});
const results=[];const check=(n,c,d='')=>{results.push({name:n,pass:!!c,detail:d});console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));};
(async()=>{
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'clay-'));const {url,proc}=await start(appDir,data);
  const browser=await chromium.launch();const page=await (await browser.newContext({viewport:{width:1366,height:900}})).newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto(url);await page.waitForSelector('#authScreen form');await page.screenshot({path:outDir+'/0_login.png'});
  await start.open(page,url);
  check('Clay is the default theme',await page.evaluate(()=>document.documentElement.dataset.theme)==='clay');
  const css=await page.evaluate(()=>{const b=document.querySelector('button.primary'),body=getComputedStyle(document.body);return {bg:body.backgroundColor,btn:b&&getComputedStyle(b).backgroundColor,radius:b&&getComputedStyle(b).borderRadius};});
  check('Cream canvas, near-black 12px primary button',css.bg==='rgb(255, 250, 240)'&&css.btn==='rgb(10, 10, 10)'&&css.radius==='12px',JSON.stringify(css));
  const stats=await page.$$eval('#stats .stat',s=>s.map(e=>getComputedStyle(e).backgroundColor));
  check('Stat cards cycle pink, teal, lavender, peach',JSON.stringify(stats.slice(0,4))===JSON.stringify(['rgb(255, 77, 139)','rgb(26, 58, 58)','rgb(184, 164, 237)','rgb(255, 176, 132)']),JSON.stringify(stats));
  await page.screenshot({path:outDir+'/1_bag_entry.png'});
  await page.click('nav button[data-page="handover"]');await page.waitForSelector('[data-open-dest]');await page.screenshot({path:outDir+'/2_section_rtn.png'});
  await page.click('[data-open-dest="2A"]');await page.waitForSelector('#handoverPDF');await page.screenshot({path:outDir+'/3_mail_list_creation.png'});
  await page.click('nav button[data-page="admin"]');await page.waitForSelector('[data-admin-tab]');await page.screenshot({path:outDir+'/4_admin.png'});
  await page.click('nav button[data-page="settings"]');await page.waitForSelector('input[name="mailTheme"][value="clay"]');
  check('Clay listed first and selected in Appearance',await page.$eval('input[name="mailTheme"]',i=>i.value==='clay'&&i.checked));
  await page.screenshot({path:outDir+'/5_settings.png',fullPage:false});
  await page.check('input[name="mailTheme"][value="heritage"]');await page.waitForFunction(()=>document.documentElement.dataset.theme==='heritage');
  check('Other themes still switch',await page.evaluate(()=>getComputedStyle(document.body).backgroundColor)!=='rgb(255, 250, 240)');
  await page.reload();await page.waitForSelector('#logoutBtn');check('Chosen theme is remembered',await page.evaluate(()=>document.documentElement.dataset.theme)==='heritage');
  await page.click('nav button[data-page="settings"]');await page.check('input[name="mailTheme"][value="clay"]');await page.waitForFunction(()=>document.documentElement.dataset.theme==='clay');
  check('No page errors',!errors.length,errors.join(' | '));
  console.log(results.filter(r=>r.pass).length+'/'+results.length+' passed');
  await browser.close();proc.kill();process.exit(results.every(r=>r.pass)?0:1);
})().catch(e=>{console.error(e);process.exit(1);});
