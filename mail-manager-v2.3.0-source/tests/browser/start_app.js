// Start an app folder's server.py on a temp data dir; resolve URL.
const {spawn}=require('child_process');
function start(appDir,dataDir){
  return new Promise((res,rej)=>{
    const p=spawn('python3',[appDir+'/server.py','--no-browser','--data-dir',dataDir],{stdio:['ignore','pipe','pipe']});
    let buf='';p.stdout.on('data',d=>{buf+=d;const m=buf.match(/http:\/\/127\.0\.0\.1:\d+\/\S+\//);if(m)res({url:m[0],proc:p});});
    p.stderr.on('data',d=>process.stderr.write(d));setTimeout(()=>rej(Error('no url')),15000);
  });
}
// v2.3.0+: create the first admin if needed, log in, and wait for the app. Older versions: just open.
start.ADMIN={emp_id:'ADM001',name:'Station Admin',password:'secret123'};
start.open=async function(page,url,user=start.ADMIN){
  await page.goto(url);
  const v=await page.evaluate(async()=>{try{const r=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'whoami'})});return r.ok?(await r.json()):null;}catch{return null;}});
  if(!v){await page.waitForSelector('nav button');return;}
  if(!v.user){
    await page.evaluate(async([u,setup])=>{await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:setup?'setup-admin':'login',...u})});},[user,v.needsSetup]);
    await page.reload();
  }
  await page.waitForSelector('#logoutBtn',{timeout:15000});
};
// Fill the v2.3.0 severe-warning master confirmation, if it is shown.
start.confirmMaster=async function(page,user=start.ADMIN){
  await page.waitForSelector('#masterConfirmForm',{timeout:10000});
  await page.fill('#mcEmp',user.emp_id);await page.fill('#mcPassword',user.password);await page.check('#mcUnderstand');await page.click('#mcConfirm');
};
module.exports=start;
