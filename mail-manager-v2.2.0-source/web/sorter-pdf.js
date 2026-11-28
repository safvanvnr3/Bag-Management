/* Standalone vector PDF exports using the application's bundled PDF-lib. */
'use strict';
window.SorterPDF=(()=>{
 const W=595.28,H=841.89,L=36,R=W-36;
 async function build(kind,batch,master,header){
  const model=MMSSorter.view(batch,master);
  if(model.review)throw Error('Resolve invalid rows and conflicting duplicates before generating a PDF.');
  if(batch.files.some(f=>f.error))throw Error('Remove or successfully re-import failed files before generating a PDF.');
  if(!model.accepted.length)throw Error('No accepted bags to export.');
  const {PDFDocument,StandardFonts,rgb}=PDFLib,doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),ink=rgb(.08,.18,.22),teal=rgb(0,.36,.34),pale=rgb(.94,.97,.96);
  let p,y;
  const text=(s,x,yy,size=10,b=false)=>{try{p.drawText(String(s),{x,y:yy,size,font:b?bold:font,color:ink});}catch(e){throw Error('PDF office names must use characters supported by the English print font. Check the source text.');}};
  function wrap(s,width,size=10,b=false){const f=b?bold:font,lines=[];let current='';for(const word of String(s).split(/\s+/)){
   if(f.widthOfTextAtSize(word,size)>width){if(current)lines.push(current);current='';for(const ch of word){if(f.widthOfTextAtSize(current+ch,size)>width){lines.push(current);current=ch;}else current+=ch;}}
   else if(current&&f.widthOfTextAtSize(current+' '+word,size)>width){lines.push(current);current=word;}else current+=(current?' ':'')+word;
  }if(current)lines.push(current);return lines.length?lines:[''];}
  function line(yy){p.drawLine({start:{x:L,y:yy},end:{x:R,y:yy},thickness:.5,color:rgb(.78,.83,.84)});}
  const date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?s.split('-').reverse().join('-'):s||'';
  function page(title){p=doc.addPage([W,H]);y=H-40;text(title,L,y,16,true);y-=23;const label=kind==='mail'?'From: '+header.from+'  |  To: '+header.to:master.dispatch+'  |  '+batch.name;
   for(const l of wrap(label,R-L,9)){text(l,L,y,9);y-=12;}
   text('Set Date: '+date(kind==='mail'?header.date:master.date)+'   |   Total Bags: '+model.accepted.length,L,y,9,true);y-=19;}
  function tableHeader(labels,widths){p.drawRectangle({x:L,y:y-23,width:R-L,height:23,color:pale});let x=L;labels.forEach((l,i)=>{text(l,x+6,y-15,9,true);x+=widths[i];});y-=23;}
  function row(cells,widths,b=false){const lines=cells.map((s,i)=>wrap(s,widths[i]-12,10,b)),h=Math.max(...lines.map(x=>x.length))*13+9;let x=L;
   lines.forEach((ls,i)=>{ls.forEach((l,j)=>text(l,x+6,y-15-j*13,10,b));x+=widths[i];});y-=h;line(y);return h;}
  if(kind==='mail'){
   if(!header?.from?.trim()||!header?.to?.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(header.date||''))throw Error('From Office, To Office and Set Date are required.');
   const widths=[38,119,152,R-L-309],labels=['SlNo','Bag Number','Closed By','Closed To'];
   page('MAIL LIST');tableHeader(labels,widths);
   model.accepted.forEach((r,i)=>{const cells=[i+1,r.bag,r.from,r.to],h=Math.max(...cells.map((s,j)=>wrap(s,widths[j]-12).length))*13+9;
    if(h>610)throw Error('An office name is too long to print. Review the row.');
    if(y-h<58){page('MAIL LIST - continued');tableHeader(labels,widths);}row(cells,widths);
   });
   if(y<140)page('MAIL LIST - totals');y-=25;text('TOTAL BAGS: '+model.accepted.length,L,y,13,true);y-=48;
   ['Prepared By','Supervisor','Received By'].forEach((s,i)=>text(s,L+i*180,y,10));
  }else if(kind==='counts'){
   page('MMS-wise Bag Count Report');
   const groups=[...model.groups.filter(g=>g.rows.length),...(model.unmatched.length?[{name:'UNMATCHED OFFICES',rows:model.unmatched}]:[])];
   const widths=[R-L-95,95];
   for(const group of groups){
    const officeCounts=new Map();for(const r of group.rows)officeCounts.set(r.officeName,(officeCounts.get(r.officeName)||0)+1);
    const heading=continued=>{text(group.name+(continued?' - continued':''),L,y,11,true);y-=15;tableHeader(['Office','Bag Count'],widths);};
    if(y<150)page('MMS-wise Bag Count Report - continued');heading(false);
    for(const [office,count] of officeCounts){const h=wrap(office,widths[0]-12).length*13+9;if(y-h<85){page('MMS-wise Bag Count Report - continued');heading(true);}row([office,count],widths);}
    if(y<85){page('MMS-wise Bag Count Report - continued');heading(true);}row(['MMS TOTAL',group.rows.length],widths,true);y-=22;
   }
   if(y<135)page('MMS-wise Bag Count Report - totals');text('GRAND TOTAL: '+model.accepted.length+' BAGS',L,y,14,true);y-=22;
   text('Matched: '+(model.accepted.length-model.unmatched.length)+'  |  Unmatched: '+model.unmatched.length+'  |  Duplicate occurrences: '+model.duplicates,L,y,9);
  }else throw Error('Unknown PDF kind.');
  const pages=doc.getPages();pages.forEach((page,i)=>{page.drawText('Tirur Mail Manager - MMS Bag Sorter',{x:L,y:25,size:8,font,color:ink});page.drawText('Page '+(i+1)+' / '+pages.length,{x:R-60,y:25,size:8,font,color:ink});});
  doc.setTitle(kind==='mail'?'Mail List':'MMS-wise Bag Count Report');doc.setAuthor(master.dispatch);return doc.save();
 }
 return {build};
})();
