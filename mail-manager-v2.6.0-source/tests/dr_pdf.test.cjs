// v2.6.0 DR / ER PDFs: the supplied sample DR rebuilt from app data; ER keep-together and signature space.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');global.window=global;global.PDFLib=require(root+'/web/vendor/pdf-lib.min.js');global.pdfjsLib=require(root+'/web/vendor/pdf.min.js');
pdfjsLib.GlobalWorkerOptions.workerSrc=root+'/web/vendor/pdf.worker.min.js';
vm.runInThisContext(fs.readFileSync(root+'/web/dr-pdf.js','utf8'));
const {sampleState,P}=require('./dr_sample.cjs');
async function text(bytes){const pdf=await pdfjsLib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:true}).promise;const out=[];for(let n=1;n<=pdf.numPages;n++){const pg=await pdf.getPage(n);const vp=pg.getViewport({scale:1});out.push(...(await pg.getTextContent()).items.filter(t=>t.str.trim()).map(t=>({s:t.str,x:t.transform[4],y:t.transform[5],p:n,w:vp.width,h:vp.height,f:t.fontName})));}await pdf.destroy();return out;}
function lines(t){const m=new Map();for(const i of t){const k=i.p+':'+Math.round(i.y);if(!m.has(k))m.set(k,[]);m.get(k).push(i);}return [...m.values()].map(a=>{a.sort((x,y)=>x.x-y.x);return {s:a.map(i=>i.s).join(' ').replace(/\s+/g,' '),p:a[0].p,y:a[0].y,x:a[0].x,f:a[0].f};});}
const has=(L,str)=>L.filter(l=>l.s.includes(str));
test('DR: sample content, A4, columns SL.No | REPORT | ORDERS BY SRM',async()=>{
 const bytes=await DRPDF.buildDR(sampleState());fs.writeFileSync(path.join(require('node:os').tmpdir(),'dr_sample.pdf'),bytes);
 const t=await text(bytes),L=lines(t),all=L.map(i=>i.s).join('|');
 assert(Math.abs(t[0].w-595.28)<1&&Math.abs(t[0].h-841.89)<1,'A4');
 for(const h of ['DAILY REPORT OF MAIL AGENT','NAME OF THE MAIL OFFICE/SECTION:','MA TIRUR RMS/2B','02/12/2026','SL.No','REPORT','ORDERS BY SRM','KOZHIKKODE RS TMO DATED 02/12/2026','MMS Wise details of parcel receipts : -','Ponnani MMS','CLT EKM RTN','EMMS 2','Perinthalmanna','KL45A5654'])assert(all.includes(h),h);
 const sl=t.filter(i=>/^[123]$/.test(i.s)&&i.x<80&&i.p===1).map(i=>i.s);assert.deepEqual(sl,['1','2','3']);
 const rep=t.find(i=>i.s==='REPORT'),srm=t.find(i=>i.s==='ORDERS BY SRM');assert(rep.x<srm.x);
 assert.equal(t.filter(i=>i.s==='OFFICIAL REPORT DATED 02/12/2026').length,2);
 // headings are bold
 const hd=t.find(i=>i.s.startsWith('KOZHIKKODE')),body=t.find(i=>i.s.startsWith('From'));assert.notEqual(hd.f,body.f);
 assert(t.some(i=>/Page 1 of \d/.test(i.s)));
});
test('DR: a long report continues on the next page and table rows are never split',async()=>{
 const s=sampleState();const r=s.extras.dr.reports[2];for(let i=0;i<40;i++)r.blocks[1].rows.push(['Extra MMS '+i,'1'+i%10+':00','KL'+i,'','',''].map(String));
 r.srm='Explain the delay at Vengara.';
 const t=await text(await DRPDF.buildDR(s));const pages=Math.max(...t.map(i=>i.p));assert(pages>=2);
 const L=lines(t);for(let i=0;i<40;i++){const a=L.filter(x=>new RegExp('Extra MMS '+i+' .*KL'+i+'$').test(x.s));assert.equal(a.length,1,'row '+i+' on one line/page');}
 assert(L.some(i=>i.s.includes('Explain the delay at'))&&L.some(i=>/Vengara.$/.test(i.s)));
});
test('ER: title line above heading, signature + office seal after every ER, ER kept on one page',async()=>{
 const s=sampleState();const bytes=await DRPDF.buildER(s);fs.writeFileSync(path.join(require('node:os').tmpdir(),'er_sample.pdf'),bytes);
 const t=await text(bytes);
 const title=t.find(i=>i.s==='ER 2 of DR of MA TIRUR RMS/2B Dated 02/12/2026'),head=t.find(i=>i.s==='KOZHIKKODE RS TMO DATED 02/12/2026');
 assert(title&&head&&title.p===head.p&&title.y>head.y);
 const sig=t.filter(i=>i.s==='Signature of Mail Agent'),seal=t.filter(i=>i.s==='Office Seal');assert.equal(sig.length,2);assert.equal(seal.length,2);
 const t2=t.find(i=>i.s==='ER 1 of DR of MA TIRUR RMS/2B Dated 02/12/2026');
 // first ER's signature comes before the second ER's title
 assert(sig[0].p<t2.p||(sig[0].p===t2.p&&sig[0].y>t2.y));
 // every ER entirely on one page
 for(const [tt,last] of [[title,'Signature of Mail Agent'],[t2,'Signature of Mail Agent']])assert(t.filter(i=>i.s===last).some(x=>x.p===tt.p));
});
test('ER: an ER that does not fit in the remaining space starts on a new page; a very long ER continues',async()=>{
 const s=sampleState();const long=[];for(let i=0;i<22;i++)long.push(P('Line '+i+' of a fairly long paragraph to fill the page with enough text for the test.'));
 s.extras.er[0].blocks=long;            // ER 1 fills most of page 1
 s.extras.er[1].blocks=s.extras.er[1].blocks.concat(long.slice(0,8)); // ER 2 cannot fit below it
 const t=await text(await DRPDF.buildER(s));
 const t2=t.find(i=>i.s.startsWith('ER 1 of DR'));assert.equal(t2.p,2,'second ER starts on page 2');
 assert.equal(t.filter(i=>i.s==='Signature of Mail Agent').map(i=>i.p).join(),'1,2');
 const huge=sampleState();huge.extras.er=[huge.extras.er[0]];for(let i=0;i<90;i++)huge.extras.er[0].blocks=huge.extras.er[0].blocks.concat([P('Para '+i+' long enough text here.')]);
 const u=lines(await text(await DRPDF.buildER(huge)));assert(Math.max(...u.map(i=>i.p))>=2);assert.equal(u.filter(i=>i.s==='Signature of Mail Agent').length,1);
 assert.equal(new Set(u.filter(i=>/^Para \d+ /.test(i.s)).map(i=>i.s.split(' ')[1])).size,90);
});
test('empty DR / ER give a clear message',async()=>{
 await assert.rejects(DRPDF.buildDR({date:'2026-12-02',extras:{dr:{office:'X',reports:[]}}}),/at least one report/);
 await assert.rejects(DRPDF.buildER({date:'2026-12-02',extras:{er:[]}}),/No Error Reports/);
});
