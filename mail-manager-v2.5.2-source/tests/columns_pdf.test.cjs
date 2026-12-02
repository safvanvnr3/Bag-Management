// v2.5.0 New format (MAIL_LIST.xlsx) PDF: the Excel example rebuilt from app records.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');global.window=global;global.PDFLib=require(root+'/web/vendor/pdf-lib.min.js');global.pdfjsLib=require(root+'/web/vendor/pdf.min.js');
pdfjsLib.GlobalWorkerOptions.workerSrc=root+'/web/vendor/pdf.worker.min.js';
for(const f of ['pdf-style.js','bag-rules.js','pdf.js','next-set.js','columns-pdf.js'])vm.runInThisContext(fs.readFileSync(root+'/web/'+f,'utf8'));
const MAP={'AC TB':'TB','L':'MAIL','L/E':'MAIL','PL':'PRCL','PKT':'PKT','SPL':'SPL'};
function excelState(extra={}){
 const offices=[['o1','PH CALICUT'],['o2','CALICUT ICH'],['o3','Calicut RMS'],['o4','DBO Calicut'],['o5','Kondotty']].map(([id,name])=>({id,name}));
 const types=[['t1','PL'],['t2','L'],['t3','L/E'],['t4','PKT'],['t5','SPL'],['t6','SPD']].map(([id,code])=>({id,code,label:code}));
 const bag=(o,t,c,n,q=1)=>({scope:'CT',office:o,type:t,closed:c,number:n||'',qty:q});
 return {date:'2026-12-28',set:'SET 2B',dispatch:'Tirur RMS L2U',routes:[],offices,types:[],entries:{},bagNumbers:{},mailDestinations:{CT:'CT 27 OUT'},
  nextSet:{CT:{entries:{},bagNumbers:{},mailLists:[{id:'m1',from:'Tirur RMS L2U',to:'PH CALICUT',mls:1,bags:4,note:''},{id:'m2',from:'Tirur ICH / 2B',to:'CALICUT ICH',mls:1,bags:3,note:''}]}},
  handoverTypes:types,bagNotes:[{scope:'CT',office:'o1',type:'t1',closed:'Ariyallur SO',note:'Resealed at counter'}],handoverDefaults:{},
  handoverBags:[bag('o1','t1','Kodinhi SO','CBL0123456789'),bag('o3','t2','Tirur RMS L2U','LBL0123456789'),bag('o3','t3','Tirur RMS L2U'),
   bag('o1','t1','Ariyallur SO','CBL1234567898'),bag('o1','t1','Ariyallur SO','CBL0987654321'),bag('o1','t1','Ariyallur SO','CBL1243568790'),bag('o4','t4','SRO Tirur'),bag('o5','t5','SP Manjeri')],
  pdfOptions:{pdfFormat:'columns',columns:MAP,generatedAt:'2026-12-28T15:00:00Z'},...extra};
}
async function text(bytes){const pdf=await pdfjsLib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:true}).promise;const out=[];for(let n=1;n<=pdf.numPages;n++)out.push(...(await (await pdf.getPage(n)).getTextContent()).items.map(t=>({s:t.str,x:t.transform[4],y:t.transform[5],p:n})));await pdf.destroy();return out;}
test('rows, columns and totals match MAIL_LIST.xlsx',async()=>{
 const s=excelState(),rows=ColumnsPDF.rowsFor(s,'CT');
 const cols=ColumnsPDF.COLS.map(c=>c[0]);
 const view=rows.map(r=>[r.from,r.to,cols[r.col],r.count,r.detail]);
 assert.deepEqual(view,[
  ['Tirur RMS L2U','PH CALICUT','TB',1,'ML WITH ( 4 ) Bags'],['Tirur ICH / 2B','CALICUT ICH','TB',1,'ML WITH ( 3 ) Bags'],
  // same office and bag type: From office A-Z (Existing-format rule); default entries would come first
  ['Ariyallur SO','PH CALICUT','PRCL',3,'PL ( CBL1234567898, CBL0987654321, CBL1243568790 )   Note: Resealed at counter'],['Kodinhi SO','PH CALICUT','PRCL',1,'PL ( CBL0123456789 )'],
  ['Tirur RMS L2U','Calicut RMS','MAIL',1,'L ( LBL0123456789 )'],['Tirur RMS L2U','Calicut RMS','MAIL',1,'L/E'],
  ['SRO Tirur','DBO Calicut','PKT',1,'PKT'],['SP Manjeri','Kondotty','SPL',1,'SPL']]);
 const bytes=await ColumnsPDF.build(s,'CT');fs.writeFileSync(path.join(require('node:os').tmpdir(),'columns_excel_example.pdf'),bytes);
 const t=await text(bytes),all=t.map(i=>i.s).join('|');
 for(const h of ['Mail List','To : CT 27 OUT','Set Date : 28-12-2026','Set Name : SET 2B','DETAILS OF DUE MAILS AND UNUSUAL MAILS','DUE MAILS','UNUSUAL MAILS','OFFICE OF','DESPATCH','DESTINATION','PRCL','T/C','TOTAL','DO Signature','RO Signature','Date Stamp DO','Date Stamp RO'])assert(all.includes(h),h);
 // totals row: TB 2, MAIL BAG 2, B/O 0, A/C 0, PRCL 4, PKT 1, SPL 1, T/C 0 ; box: due 4, unusual 6, total 10
 const totalY=t.find(i=>i.s==='TOTAL'&&i.x<100).y,totals=t.filter(i=>Math.abs(i.y-totalY)<1&&/^\d+$/.test(i.s)).sort((a,b)=>a.x-b.x).map(i=>+i.s);
 assert.deepEqual(totals,[2,2,0,0,4,1,1,0]);
 const box=l=>{const k=t.find(i=>i.s===l&&i.x>400);return +t.filter(i=>Math.abs(i.y-k.y)<1&&/^\d+$/.test(i.s))[0].s;};
 assert.equal(box('DUE MAILS'),2);assert.equal(box('UNUSUAL MAILS'),6);assert.equal(box('TOTAL'),8);  /* v2.5.2: ML count not in Due Mails */assert.equal(t.filter(i=>i.s==='TOTAL'&&i.x>400).length,1);
});
test('unmapped bag type stops the PDF with its code',async()=>{
 const s=excelState();s.handoverBags.push({scope:'CT',office:'o5',type:'t6',closed:'X',number:'',qty:1});
 assert.throws(()=>ColumnsPDF.rowsFor(s,'CT'),/no column in the New format: SPD/);
});
test('count in the last columns puts details on their own line; long lists continue on the next page',async()=>{
 const s=excelState({pdfOptions:{pdfFormat:'columns',columns:{...MAP,SPD:'TC'},generatedAt:'2026-12-28T15:00:00Z'}});
 for(let i=0;i<120;i++)s.handoverBags.push({scope:'CT',office:'o5',type:'t6',closed:'Long Origin Office Name '+(i%3),number:'SPD'+String(1000000000+i),qty:1});
 const t=await text(await ColumnsPDF.build(s,'CT'));
 assert.equal(new Set(t.map(i=>i.s).join(' ').match(/SPD\d{10}/g)).size,120);
 assert(Math.max(...t.map(i=>i.p))>=2);
 assert(t.filter(i=>i.s==='DO Signature').length===Math.max(...t.map(i=>i.p)));
});
test('v2.5.2: Total Bags in this ML = Due (bags only, no ML count) + Unusual + bags in MLs (Excel example: 2 + 6 + 7 = 15)',async()=>{
 const t=await text(await ColumnsPDF.build(excelState(),'CT')),all=t.map(i=>i.s).join('|');
 assert(all.includes('Total Bags in this ML : 15'),'total line');
 assert(all.includes('(Due Mails 2 + Unusual Mails 6 + Bags in MLs 7)'));
 const total=t.find(i=>i.s==='Total Bags in this ML : 15'),tableTotal=t.find(i=>i.s==='TOTAL'&&i.x<100);
 assert(total.y<tableTotal.y,'below the table');
});
test('v2.5.1: details on their own line are right-aligned',async()=>{
 const t=await text(await ColumnsPDF.build(excelState(),'CT'));
 const W=595.28,R=W-36;const own=t.find(i=>i.s.startsWith('PL ( CBL1234567898'));const inline=t.find(i=>i.s.startsWith('L ( LBL0123456789'));
 assert(own.x>36+108+118+20,'not at the left of the detail line');
 // right-aligned: same right edge as the table (within 6 pt) — measure with the font used by the PDF
 const {PDFDocument,StandardFonts}=PDFLib;const f=await (await PDFDocument.create()).embedFont(StandardFonts.HelveticaBold);
 assert(Math.abs(own.x+f.widthOfTextAtSize(own.s,10)-(R-4))<1.5,'right edge');
 assert(inline.x<R-f.widthOfTextAtSize(inline.s,10)-20,'inline details stay left-aligned beside the count');
});
