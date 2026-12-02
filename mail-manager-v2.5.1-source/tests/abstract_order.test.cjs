// v2.4.0: abstract first-column width is fixed; handover PDF follows the default-entry order.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');global.window=global;global.PDFLib=require(root+'/web/vendor/pdf-lib.min.js');global.pdfjsLib=require(root+'/web/vendor/pdf.min.js');
pdfjsLib.GlobalWorkerOptions.workerSrc=root+'/web/vendor/pdf.worker.min.js';
for(const f of ['pdf-style.js','abstract-pdf.js','bag-rules.js','pdf.js','next-set.js','next-set-pdf.js'])vm.runInThisContext(fs.readFileSync(root+'/web/'+f,'utf8'));
async function items(bytes){const pdf=await pdfjsLib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:true}).promise;const pages=[];for(let n=1;n<=pdf.numPages;n++){const pg=await pdf.getPage(n);pages.push({w:pg.view[2],items:(await pg.getTextContent()).items.map(t=>({s:t.str,x:t.transform[4]}))});}await pdf.destroy();return pages;}
const set={date:'2026-11-29',name:'SET 2B',dispatch:'Tirur RMS L2U'};
const LONG='Thiruvananthapuram Speed Post Hub';
for(const nTypes of [2,8,16,30]){
 test(`abstract with ${nTypes} bag types keeps the From office column width`,async()=>{
  const types=Array.from({length:nTypes},(_,i)=>'TYPE'+(i+1));
  const spec={title:'Receipt Abstract - MMS Side',set,columns:['From office',...types,'Total'],rows:[[LONG,...types.map((_,i)=>i+1),nTypes*(nTypes+1)/2],['Kozhikode PH',...types.map(()=>1),nTypes]],total:['TOTAL',...types.map((_,i)=>i+2),nTypes*(nTypes+1)/2+nTypes],tail:1};
  const width=t=>12*String(t).length;const plan=AbstractPDF.plan(spec,(t)=>0)||null;
  const pages=await items(await AbstractPDF.build(spec));
  const all=pages.flatMap(p=>p.items);
  // the long office name is never wrapped and appears once per part
  const parts=Math.max(1,(all.filter(i=>/^Part \d+ of \d+/.test(i.s)).length));
  assert.equal(all.filter(i=>i.s===LONG).length,parts);
  // first bag-type header always starts after the same fixed first column
  const firstTypeX=pages.flatMap(p=>p.items.filter(i=>/^TYPE\d+$/.test(i.s)).slice(0,1).map(i=>i.x));
  const nameLimit=36+130;assert(firstTypeX.every(x=>x>=nameLimit),JSON.stringify(firstTypeX));
  // every bag type header and the totals are present; Total in every part
  for(const t of types)assert(all.some(i=>i.s===t),t);
  assert.equal(all.filter(i=>i.s==='Total').length>=parts,true);
  assert.equal(all.filter(i=>i.s==='TOTAL').length,parts);
  if(nTypes<=2)assert.equal(pages[0].w<600,true);       // portrait when it fits
  if(nTypes===30)assert(parts>1);
 });
}
test('plan: name column width is identical for 2 and 30 bag types',()=>{const w=t=>6*String(t).length;const mk=n=>({columns:['From office',...Array.from({length:n},(_,i)=>'T'+i),'Total'],rows:[[LONG,...Array(n).fill(1),n]],tail:1});assert.equal(AbstractPDF.plan(mk(2),w).nameW,AbstractPDF.plan(mk(30),w).nameW);});
test('handover PDF follows the default-entry order (bags and MLs)',async()=>{
 const s={id:'x',date:'2026-11-29',set:'SET 2B',dispatch:'Tirur RMS L2U',routes:[],offices:[{id:'o1',name:'Alpha SO'},{id:'o2',name:'Beta SO'},{id:'o3',name:'Gamma SO'}],types:[],entries:{},bagNumbers:{},mailDestinations:{'2A':'MA Tirur RMS/2A'},
  nextSet:{'2A':{entries:{},bagNumbers:{},mailLists:[{id:'m1',from:'Tirur RMS',to:'First ML',mls:1,bags:1},{id:'m2',from:'Tirur RMS',to:'Second ML',mls:1,bags:2},{id:'m3',from:'Other',to:'Manual ML',mls:1,bags:3}]}},
  handoverTypes:[{id:'t1',code:'PL',label:'PL'}],bagNotes:[],
  handoverBags:[{scope:'2A',office:'o1',type:'t1',closed:'K PH',number:'',qty:1},{scope:'2A',office:'o2',type:'t1',closed:'K PH',number:'',qty:2},{scope:'2A',office:'o3',type:'t1',closed:'K PH',number:'',qty:3}],
  handoverDefaults:{defaultBags:[{id:'b3',scope:'2A',office:'o3',type:'t1',closed:'K PH'},{id:'b1',scope:'2A',office:'o1',type:'t1',closed:'K PH'}],defaultMLs:[{id:'d2',scope:'2A',from_office:'Tirur RMS',to_office:'Second ML'}],templates:[{id:'t',scope:'2A',from_office:'Tirur RMS',to_office:'First ML',mls:1}]}};
 const text=(await items(await NextSetPDF.build(s,'2A'))).flatMap(p=>p.items).map(i=>i.s).join('|');
 const pos=t=>text.indexOf(t);
 assert(pos('Gamma SO')<pos('Alpha SO')&&pos('Alpha SO')<pos('Beta SO'),'loose order');
 assert(pos('Second ML')<pos('First ML')&&pos('First ML')<pos('Manual ML'),'ML order');
});
