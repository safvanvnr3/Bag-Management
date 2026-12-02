/* Offline PDF generation. PDF-lib is bundled locally; no network is used. */
window.MailPDF = (() => {
 const {PDFDocument,StandardFonts,rgb}=PDFLib;
 const W=595.28,H=841.89,L=42,R=W-42;
 function wrap(text,font,size,width){let lines=[],line='';for(const word of String(text).split(/\s+/)){if(font.widthOfTextAtSize(word,size)>width){if(line)lines.push(line);line='';for(const ch of word){if(font.widthOfTextAtSize(line+ch,size)>width){lines.push(line);line=ch}else line+=ch}}else if(line&&font.widthOfTextAtSize(line+' '+word,size)>width){lines.push(line);line=word}else line+=(line?' ':'')+word}if(line)lines.push(line);return lines.length?lines:[''];}
 const sum=obj=>Object.values(obj||{}).reduce((a,b)=>a+b,0);
 function officesFor(s,routeId){return s.offices.filter(o=>o.routeId===routeId&&sum(s.entries[o.id])>0)}
 function routeTotal(s,routeId){return officesFor(s,routeId).reduce((n,o)=>n+sum(s.entries[o.id]),0)}
 function generatedLabel(s){
  if(!s.pdfOptions?.addTime)return '';
  const d=new Date(s.pdfOptions.generatedAt);if(!Number.isFinite(d.getTime()))throw Error('Invalid PDF generation time.');
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).formatToParts(d).map(p=>[p.type,p.value]));
  return `Generated: ${parts.day}-${parts.month}-${parts.year} ${parts.hour}:${parts.minute} ${parts.dayPeriod.toUpperCase()} IST`;
 }
 async function build(s,routeId){
  const route=s.routes.find(r=>r.id===routeId);if(!route)throw Error('MMS not found.');
  const offices=officesFor(s,routeId);if(s.pdfOptions?.pdfFormat==='regular'&&routeTotal(s,routeId)>10000)throw Error('New format supports up to 10,000 bags per MMS. Use Existing format for larger quantities.');if(!offices.length)throw Error('This MMS has no bags to export.');
  const doc=await PDFDocument.create();doc.setTitle(route.name+' - '+s.date+' - '+s.set);doc.setAuthor(s.dispatch);
  // v2.3.0: Handover style - all text Helvetica-Bold, heavy black.
  const bold=await doc.embedFont(StandardFonts.HelveticaBold),normal=bold;
  const line=(p,x1,y,x2)=>p.drawLine({start:{x:x1,y},end:{x:x2,y},thickness:MailStyle.BORDER,color:MailStyle.BLACK});
  function txt(p,t,x,y,size=11,isBold=false){MailStyle.draw(p,t,x,y,size,bold)}
  function centered(p,t,y,size=16){txt(p,t,(W-bold.widthOfTextAtSize(t,size))/2,y,size,true)}
  function fitted(p,t,x,y,width,size=11,isBold=false){const font=isBold?bold:normal;txt(p,t,x,y,Math.min(size,size*Math.max(1,width-2)/Math.max(1,font.widthOfTextAtSize(String(t),size))),isBold)}
  function paragraph(p,t,x,y,width,size=12,isBold=false){let lines=wrap(t,isBold?bold:normal,size,width);lines.forEach((l,i)=>txt(p,l,x,y-i*(size+3),size,isBold));return lines.length*(size+3)}
  function base(title){let p=doc.addPage([W,H]);centered(p,'Department of Posts, India',795,16);let dl=wrap(s.dispatch,bold,14,R-L);dl.forEach((t,i)=>centered(p,t,765-i*17,14));centered(p,title,720,17);line(p,L,701,R);return p}
  function metadata(p,dest){fitted(p,dest,L,680,R-L,12,true);txt(p,'Set Date : '+s.date.split('-').reverse().join('-'),L,651,11,true);fitted(p,'Set Name : '+s.set,305,651,R-305,11,true);line(p,L,638,R);const time=generatedLabel(s);if(time)txt(p,time,L,622,9)}
  function cell(p,t,x,top,width,height,size=12,isBold=false){p.drawRectangle({x,y:top-height,width,height,borderWidth:MailStyle.BORDER,borderColor:MailStyle.BLACK,...(isBold?{color:MailStyle.GREY}:{})});paragraph(p,t,x+7,top-18,width-14,size,isBold)}
  const xs=[L,184,367,R], total=routeTotal(s,routeId);
  // Covering cells: print the ML/bag count as sharp vector Helvetica 12 pt.
  // Only optional Malayalam/English remarks need a separately shaped raster.
  let groups=[[]],used=0;
  const coveringSize=12,coverLineHeight=16,coverValueWidth=R-xs[2]-14;
  for(const o of offices){
   const note=String(s.coveringNotes?.[o.id]||'').trim();
   const label='1 ML with ('+sum(s.entries[o.id])+') Bags';
   const art=note?await noteDrawing(note,{width:coverValueWidth,fontsize:12,lineHeight:17,padding:1,maxHeight:270,shrinkToFit:true}):null;
   const inline=Boolean(art&&art.lineCount===1&&art.width+normal.widthOfTextAtSize(label,coveringSize)+10<=coverValueWidth);
   const contentHeight=art?(inline?31:38+art.height):31;
   const destinationHeight=wrap(BagRules.coveringDestination(s,o),normal,coveringSize,xs[2]-xs[1]-14).length*coverLineHeight+13;
   const height=Math.max(31,destinationHeight,contentHeight);
   if(used+height>475&&groups[groups.length-1].length){groups.push([]);used=0;}
   groups[groups.length-1].push({o,height,art,label,inline});used+=height;
  }
  groups.forEach((group,ix)=>{
   let p=base('Mail List Covering');metadata(p,'To : '+route.name+(/MMS$/i.test(route.name)?'':' MMS'));
   if(groups.length>1)txt(p,'Covering '+(ix+1)+' of '+groups.length,R-100,622,9);
   let y=610;['Office of Despatch','Office of Destination','No. of MLs and Bags'].forEach((h,i)=>cell(p,h,xs[i],y,xs[i+1]-xs[i],39,MailStyle.BODY,true));y-=39;
   let dispatchText=s.dispatch+' / '+s.set;let dlines=wrap(dispatchText,normal,12,xs[1]-L-14);
   let height=group.reduce((n,r)=>n+r.height,0);const minimum=dlines.length*16+16;
   if(height<minimum){group[group.length-1].height+=minimum-height;height=minimum;}
   p.drawRectangle({x:L,y:y-height,width:xs[1]-L,height,borderWidth:MailStyle.BORDER,borderColor:MailStyle.BLACK});
   dlines.forEach((t,i)=>txt(p,t,L+7,y-height/2+(dlines.length-1)*8-i*16,12));
   for(const {o,height:h,art,label,inline} of group){
    cell(p,BagRules.coveringDestination(s,o),xs[1],y,xs[2]-xs[1],h,12);
    p.drawRectangle({x:xs[2],y:y-h,width:R-xs[2],height:h,borderWidth:MailStyle.BORDER,borderColor:MailStyle.BLACK});
    txt(p,label,xs[2]+7,y-18,12);
    if(art){const x=inline?xs[2]+7+normal.widthOfTextAtSize(label,12)+9:xs[2]+7;
     const top=inline?y-8:y-36;
     p.drawImage(art.img,{x,y:top-art.height,width:art.width,height:art.height});}
    y-=h;
   }
   const label='Total Bags : '+total;txt(p,label,R-bold.widthOfTextAtSize(label,14),y-30,14,true);
   txt(p,'Despatched By',L,42,11);txt(p,'Received By',R-75,42,11);
  });
  // Render Unicode notes through the OS/browser text shaping engine, not
  // PDF StandardFonts (which cannot encode Malayalam). No font files are shipped.
  async function noteDrawing(note,settings={}){
   if(typeof OffscreenCanvas==='undefined')throw Error('Office ML notes require a current Edge or Chrome browser.');
   const {width=R-L-18,fontsize=12.5,lineHeight=19,padding=6,maxHeight=570,preserveSpaces=false,shrinkToFit=false}=settings;const scale=3;
   const measureCanvas=new OffscreenCanvas(8,8),measure=measureCanvas.getContext('2d');
   if(!measure)throw Error('The PDF text canvas is unavailable.');
   const family='Arial, "Nirmala UI", "Noto Sans Malayalam", "Kartika", sans-serif';
   measure.font=`${fontsize}px ${family}`;
   const lines=[],maxWidth=width-padding*2;
   const units=text=>{if(typeof Intl!=='undefined'&&Intl.Segmenter)return [...new Intl.Segmenter('ml',{granularity:'grapheme'}).segment(text)].map(x=>x.segment);return Array.from(text)};
   function pushLong(word){let line='';for(const piece of units(word)){if(line&&measure.measureText(line+piece).width>maxWidth){lines.push(line);line=piece;}else line+=piece;}return line;}
   for(const paragraph of note.split('\n')){
    if(!paragraph.trim()){lines.push('');continue;}
    let line='';const tokens=preserveSpaces?(paragraph.trim().match(/\S+|\s+/g)||[]):paragraph.trim().split(/\s+/);
    for(const word of tokens){
     if(preserveSpaces&&!line&&!word.trim())continue;
     const candidate=line?(preserveSpaces?line+word:line+' '+word):word;
     if(measure.measureText(candidate).width<=maxWidth){line=candidate;continue;}
     if(line)lines.push(line.trimEnd());
     if(preserveSpaces&&!word.trim()){line='';continue;}
     line=measure.measureText(word).width<=maxWidth?word:pushLong(word);
    }lines.push(line.trimEnd());
   }
   const height=Math.ceil(lines.length*lineHeight+padding*2+5);
   if(height>maxHeight)throw Error('A note is too long for the PDF layout. Shorten the note or reduce line breaks.');
   const inkWidth=Math.max(0,...lines.map(x=>measure.measureText(x).width));
   const actualWidth=shrinkToFit?Math.min(width,Math.ceil(inkWidth+padding*2+2)):width;
   const canvas=new OffscreenCanvas(Math.max(1,Math.ceil(actualWidth*scale)),Math.ceil(height*scale)),ctx=canvas.getContext('2d');
   if(!ctx)throw Error('The PDF canvas cannot draw notes.');
   ctx.scale(scale,scale);ctx.clearRect(0,0,actualWidth,height);ctx.fillStyle='#000';ctx.textBaseline='top';ctx.font=`${fontsize}px ${family}`;
   lines.forEach((line,i)=>ctx.fillText(line,padding,padding+i*lineHeight,maxWidth));
   const blob=await canvas.convertToBlob({type:'image/png'}),img=await doc.embedPng(await blob.arrayBuffer());
   return {img,width:actualWidth,height,lineCount:lines.length};
  }
  async function regularOffice(office){
   const firstPage=doc.getPageCount(),rows=[],counts=new Map();
   for(const t of s.types){
    const n=s.entries[office.id]?.[t.id]||0;if(!n)continue;
    const numbers=s.bagNumbers?.[office.id]?.[t.id]||[];
    if(numbers.length>n)throw Error('Bag numbers exceed the recorded quantity. Correct the records first.');
    counts.set(t.code,(counts.get(t.code)||0)+n);
    for(let i=0;i<n;i++){
     const values=[String(rows.length+1),numbers[i]?String(numbers[i]).toUpperCase():'NUMBER NOT ENTERED',t.code,t.closed||''];
     const lines=values.map((v,col)=>wrap(v,normal,10.5,[36,195,69,R-L-324][col]));
     rows.push({values,lines,height:Math.max(24,...lines.map(a=>a.length*13+10))});
    }
   }
   const date=new Date(s.pdfOptions.generatedAt);if(!Number.isFinite(date.getTime()))throw Error('Invalid despatch date/time. Generate the PDF again.');
   const dp=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
   const despatchTime=`${dp.day}-${dp.month}-${dp.year} ${dp.hour}:${dp.minute} IST`;
   const cx=[L,L+44,L+247,L+324,R];
   function header(){
    const p=doc.addPage([W,H]);
    centered(p,'Department of Posts, India',795,14);centered(p,'Tirur RMS L2U',769,18);centered(p,'Regular Mail List',747,12);line(p,L,736,R);
    txt(p,'Despatched To',L,719,9);txt(p,'Despatched Date Time',305,719,9);
    fitted(p,office.name,L,702,250,12,true);txt(p,despatchTime,305,702,11,true);
    txt(p,'Date of Set: '+s.date.split('-').reverse().join('-'),L,680,10.5);fitted(p,'Set No: '+s.set,305,680,R-305,10.5,true);
    return p;
   }
   function tableHeader(p,y){
    p.drawRectangle({x:L,y:y-26,width:R-L,height:26,color:MailStyle.GREY});
    ['SrNo','Bag Number','Bag Type','Closed By'].forEach((v,i)=>{p.drawRectangle({x:cx[i],y:y-26,width:cx[i+1]-cx[i],height:26,borderWidth:MailStyle.BORDER,borderColor:MailStyle.BLACK});txt(p,v,cx[i]+6,y-17,10.5,true);});return y-26;
   }
   function signatures(p){
    for(const [x,w,label] of [[L,150,'Bag Despatched By'],[225,140,'Supervisor'],[R-150,150,'Bag Received By']]){
     line(p,x,83,x+w);fitted(p,label,x,66,w,10.5,true);
    }
   }
   let p,y,index=0;
   while(index<rows.length){
    p=header();y=tableHeader(p,664);let pageCount=0;
    while(index<rows.length&&pageCount<18&&y-rows[index].height>=206){
     const row=rows[index];
     for(let i=0;i<4;i++){
      p.drawRectangle({x:cx[i],y:y-row.height,width:cx[i+1]-cx[i],height:row.height,borderWidth:MailStyle.BORDER,borderColor:MailStyle.BLACK});
      row.lines[i].forEach((v,j)=>txt(p,v,cx[i]+6,y-16-j*13,10.5));
     }
     y-=row.height;index++;pageCount++;
    }
    if(!pageCount)throw Error('A record is too long for the new mail-list format. Shorten its office name or bag number.');
    if(index<rows.length){txt(p,'Bags on this page: '+pageCount,L,y-20,10);txt(p,'Continued on next page',R-125,y-20,10);}
   }
   const entries=[...counts],blocks=[];
   for(let i=0;i<entries.length;i+=12){const data=entries.slice(i,i+12),cw=(R-L)/data.length;const labels=data.map(([code])=>wrap(code,bold,9,cw-8));const h=Math.max(18,...labels.map(a=>a.length*11+8));blocks.push({data,cw,labels,h});}
   const summaryHeight=blocks.reduce((n,b)=>n+b.h+22,0)+48;
   if(y-summaryHeight<110){p=header();y=660;}
   txt(p,'Bag Count',L,y-26,11.5,true);y-=36;
   for(const b of blocks){
    if(y-b.h-22<150){p=header();y=624;txt(p,'Bag Count (continued)',L,634,11.5,true);}
    b.data.forEach(([code,count],i)=>{
     const x=L+i*b.cw;p.drawRectangle({x,y:y-b.h,width:b.cw,height:b.h,color:MailStyle.GREY,borderWidth:MailStyle.BORDER,borderColor:MailStyle.BLACK});
     b.labels[i].forEach((v,j)=>txt(p,v,x+(b.cw-bold.widthOfTextAtSize(v,9))/2,y-12-j*11,9,true));
     p.drawRectangle({x,y:y-b.h-22,width:b.cw,height:22,borderWidth:MailStyle.BORDER,borderColor:MailStyle.BLACK});
     const val=String(count);txt(p,val,x+(b.cw-bold.widthOfTextAtSize(val,11))/2,y-b.h-15,11,true);
    });y-=b.h+22;
   }
   txt(p,'Total bags: '+rows.length,L,y-22,13,true);y-=40;
   const note=String(s.notes?.[office.id]||'').trim();
   if(note){
    const art=await noteDrawing(note),noteHeight=Math.min(500,art.height),noteWidth=art.width*noteHeight/art.height;
    if(y-noteHeight-24<120){p=header();y=660;}
    txt(p,'REMARKS / NOTES',L,y,11,true);p.drawImage(art.img,{x:L+8,y:y-10-noteHeight,width:noteWidth,height:noteHeight});
   }
   signatures(p);
   const pages=doc.getPages().slice(firstPage);
   pages.forEach((pg,i)=>txt(pg,'Office list '+(i+1)+' of '+pages.length,R-110,38,9));
  }
  for(const office of offices){
   if(s.pdfOptions?.pdfFormat==='regular'){await regularOffice(office);continue;}
   const note=String(s.notes?.[office.id]||'').trim();
   const noteArt=note?await noteDrawing(note):null;
   const hasNumbers=Object.values(s.bagNumbers?.[office.id]||{}).some(a=>a.length);
   const ox=hasNumbers?[L,110,170,246,R]:[L,194,298,R];
   const size=MailStyle.BODY,rawRows=[];
   const numberGap=6,numberColumnWidth=hasNumbers?(R-ox[3]-14-numberGap*2)/3:0;
   for(const t of s.types.filter(t=>(s.entries[office.id]||{})[t.id]>0)){
    const numbers=(s.bagNumbers?.[office.id]?.[t.id]||[]).map(n=>String(n).toUpperCase());
    let groups=[];
    if(numbers.length){
     let group={numbers:[],gridRows:[],lineCount:0};
     // Keep upload order: read left to right across three columns, then down.
     for(let i=0;i<numbers.length;i+=3){
      const cells=numbers.slice(i,i+3).map(n=>({number:n,lines:wrap(n,normal,size,numberColumnWidth)}));
      const rowLines=Math.max(...cells.map(c=>c.lines.length));
      if(group.numbers.length&&group.lineCount+rowLines>22){groups.push(group);group={numbers:[],gridRows:[],lineCount:0};}
      group.numbers.push(...cells.map(c=>c.number));group.gridRows.push(cells);group.lineCount+=rowLines;
     }
     if(group.numbers.length)groups.push(group);
    }else groups=[{numbers:[],gridRows:[],lineCount:0}];
    groups.forEach((g,i)=>{
     const label=t.label+(i?' (cont.)':'');
     const height=Math.max(32,wrap(String(numbers.length?g.numbers.length:s.entries[office.id][t.id]),normal,size,ox[2]-ox[1]-14).length*16+14,wrap(label,normal,size,ox[1]-ox[0]-14).length*16+14,wrap(t.closed,normal,size,ox[3]-ox[2]-14).length*16+14,hasNumbers?g.lineCount*16+14:0);
     rawRows.push({t,label,n:numbers.length?g.numbers.length:s.entries[office.id][t.id],gridRows:g.gridRows,height});
    });
   }
   let chunks=[[]],used=0;
   for(const row of rawRows){const chunk=chunks[chunks.length-1];if(chunk.length&&used+row.height>(chunks.length===1?400:560)){chunks.push([]);used=0;}chunks[chunks.length-1].push(row);used+=row.height;}
   const parts=chunks.length;
   for(let part=0;part<parts;part++){
    let p;if(part===0){p=base('Mail List');metadata(p,'Despatched TO : '+office.name);}else{p=doc.addPage([W,H]);}
    if(parts>1)txt(p,'Office Mail List - Page '+(part+1)+' of '+parts,R-180,part===0?622:780,10);
    let y=part===0?600:760;const headings=hasNumbers?['Bag Type','No. of Bags','Closed By','Bag Numbers']:['Bag Type','No. of Bags','Closed By'];
    headings.forEach((h,i)=>cell(p,h,ox[i],y,ox[i+1]-ox[i],38,MailStyle.BODY,true));y-=38;
    let pageTotal=0;
    for(const row of chunks[part]){
     pageTotal+=row.n;
     [row.label,String(row.n),row.t.closed].forEach((v,i)=>cell(p,v,ox[i],y,ox[i+1]-ox[i],row.height,i===1?Math.min(size,(ox[2]-ox[1]-15)/normal.widthOfTextAtSize(v,1)):size));
     if(hasNumbers){
      cell(p,'',ox[3],y,R-ox[3],row.height,12);
      if(row.gridRows.length){
       let offset=0;
       for(const cells of row.gridRows){
        cells.forEach((c,column)=>c.lines.forEach((text,lineIndex)=>txt(p,text,ox[3]+7+column*(numberColumnWidth+numberGap),y-18-offset-lineIndex*16,size)));
        offset+=Math.max(...cells.map(c=>c.lines.length))*16;
       }
      }
     }
     y-=row.height;
    }
    const officeTotal=sum(s.entries[office.id]);fitted(p,'Total Bags for office : '+officeTotal,305,y-29,R-305,12,true);
    if(parts>1)txt(p,'Bags on this page : '+pageTotal,305,y-48,10);
    if(!noteArt){
     line(p,L,100,R);txt(p,'Bags Despatched By',L,65);txt(p,'Bags Received By',R-104,65);
    }else if(part===parts-1){
     // Keep notes with the signatures. If the final bag table is too long,
     // create a continuation page rather than overlapping the table/footer.
     const noteTop=y-51;
     if(noteTop-noteArt.height>=131){
      txt(p,'REMARKS / NOTES',L,noteTop,11,true);
      p.drawImage(noteArt.img,{x:L+8,y:noteTop-8-noteArt.height,width:noteArt.width,height:noteArt.height});
      line(p,L,100,R);txt(p,'Bags Despatched By',L,65);txt(p,'Bags Received By',R-104,65);
     }else{
      const notesPage=doc.addPage([W,H]);
      fitted(notesPage,'Mail List - Remarks / Notes (continued)',L,791,R-L,13,true);
      fitted(notesPage,'Despatched TO : '+office.name,L,763,R-L,12,true);
      txt(notesPage,'Set Date : '+s.date.split('-').reverse().join('-'),L,738,10);
      line(notesPage,L,724,R);
      txt(notesPage,'REMARKS / NOTES',L,698,11,true);
      notesPage.drawImage(noteArt.img,{x:L+8,y:681-noteArt.height,width:noteArt.width,height:noteArt.height});
      line(notesPage,L,100,R);txt(notesPage,'Bags Despatched By',L,65);txt(notesPage,'Bags Received By',R-104,65);
     }
    }
   }
  }
  doc.getPages().forEach((p,i)=>{const l='Page '+(i+1)+' of '+doc.getPageCount();txt(p,l,(W-bold.widthOfTextAtSize(l,9))/2,19,9);});
  return finish(doc,normal,bold);
 }
 async function finish(doc,normal,bold){
  // Exact family as the supplied Regular Mail List: PDF base-14 Helvetica.
  // PDF viewers and printers implement this standard font natively.
  return doc.save();
 }
 return {build,officesFor,routeTotal,sum,finish,generatedLabel};
})();
