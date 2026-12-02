const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');global.window=global;
// Usage: node tests/pdf_formats_smoke.cjs WEB_DIR OUTPUT_DIR
const web=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);global.PDFLib=require(web+'/vendor/pdf-lib.min.js');
for(const f of ['pdf-style.js','bag-rules.js','fonts.js','pdf.js'])vm.runInThisContext(fs.readFileSync(web+'/'+f,'utf8'));
const src=fs.readFileSync(web+'/app.js','utf8');vm.runInThisContext(src.slice(src.indexOf('function pdfSession('),src.indexOf('function workerPDF(')));
const seed=JSON.parse(fs.readFileSync(path.join(web,fs.existsSync(web+'/seed.json')?'seed.json':'../seed.json')));
const state={...seed,id:'test',date:'2026-11-14',name:'SET2B',dispatch:'Tirur RMS L2U',bags:[],mls:[],notes:{},coveringNotes:{}};
const manual=new Set([2,7,11,13,14]),codes=['PL','PL','PL','SPD','SPD','L','L/E','L/E','SPL','CLT PC','PSD','BLD','KFGN','PKT','AC TB','LPC'];
for(let i=0;i<codes.length;i++){const t=seed.types.find(t=>t.code===codes[i]);state.bags.push({id:'b'+i,scope:'mms',office:'o1',type:t.id,closed:t.closed||'Tirur RMS',number:manual.has(i)?'':'abc'+String(i+1).padStart(10,'0'),qty:1});}
(async()=>{
 fs.mkdirSync(out,{recursive:true});const before=JSON.stringify(state);
 for(const fmt of ['existing','regular']){
  const s=pdfSession(state);s.pdfOptions={pdfFormat:fmt,addTime:false,generatedAt:'2026-11-14T21:00:00Z'};
  const bytes=await MailPDF.build(s,'r1');fs.writeFileSync(out+'/'+fmt+'.pdf',bytes);assert.equal((await PDFLib.PDFDocument.load(bytes)).getPageCount(),fmt==='regular'?2:3);
 }
 const bulk=structuredClone(state);bulk.bags=[{...state.bags[0],number:'',qty:37}];
 let s=pdfSession(bulk);s.pdfOptions={pdfFormat:'regular',addTime:true,generatedAt:'2026-11-14T21:00:00Z'};
 let bytes=await MailPDF.build(s,'r1');fs.writeFileSync(out+'/multipage.pdf',bytes);assert.equal((await PDFLib.PDFDocument.load(bytes)).getPageCount(),4);
 const long=structuredClone(state);long.offices[0].name='Very Long Destination Office Name For Testing Line And Column Fit';long.bags=[{...state.bags[0],number:'A'.repeat(70),closed:'Long Origin Office '.repeat(3).trim()}];s=pdfSession(long);s.pdfOptions={pdfFormat:'regular',generatedAt:'2026-11-14T21:00:00Z'};fs.writeFileSync(out+'/long.pdf',await MailPDF.build(s,'r1'));
 const many=structuredClone(state);many.types=Array.from({length:168},(_,i)=>({id:'custom'+i,code:'B'+i,label:'Type '+i,closed:'Origin'}));many.bags=many.types.map((t,i)=>({...state.bags[0],id:'custombag'+i,type:t.id,number:'',qty:1}));s=pdfSession(many);s.pdfOptions={pdfFormat:'regular',generatedAt:'2026-11-14T21:00:00Z'};fs.writeFileSync(out+'/many-types.pdf',await MailPDF.build(s,'r1'));
 bulk.bags[0].qty=10001;s=pdfSession(bulk);s.pdfOptions={pdfFormat:'regular',generatedAt:'2026-11-14T21:00:00Z'};await assert.rejects(MailPDF.build(s,'r1'),/10,000 bags/);
 assert.equal(JSON.stringify(state),before);console.log('PASS: both formats, 12 types, numbered/manual rows, multi-page quantities, long fields, large-count guard, no source mutation.');
})().catch(e=>{console.error(e);process.exitCode=1});
