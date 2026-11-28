// Start an app folder's server.py on a temp data dir; resolve URL.
const {spawn}=require('child_process');
module.exports=function start(appDir,dataDir){
  return new Promise((res,rej)=>{
    const p=spawn('python3',[appDir+'/server.py','--no-browser','--data-dir',dataDir],{stdio:['ignore','pipe','pipe']});
    let buf='';p.stdout.on('data',d=>{buf+=d;const m=buf.match(/http:\/\/127\.0\.0\.1:\d+\/\S+\//);if(m)res({url:m[0],proc:p});});
    p.stderr.on('data',d=>process.stderr.write(d));setTimeout(()=>rej(Error('no url')),15000);
  });
};
