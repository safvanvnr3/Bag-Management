/* Offline conversion of Regular Mail List PDFs with the supplied column layout. */
window.PDFExcel=(()=>{
 const headings=['SrNo','Bag Number','Bag Type','Closed By','Closed To'];
 function joined(items){const lines=[];for(const t of items.sort((a,b)=>a.y-b.y||a.x-b.x)){let line=lines.find(l=>Math.abs(l.y-t.y)<3);if(!line){line={y:t.y,parts:[]};lines.push(line);}line.parts.push(t);}return lines.sort((a,b)=>a.y-b.y).map(l=>l.parts.sort((a,b)=>a.x-b.x).map(t=>t.s).join(' ').trim()).join('\n').replace(/-\n/g,'').replace(/\n/g,' ').replace(/\s+/g,' ').trim();}
 // APT sometimes moves the final cell of a page to the next page's left
 // margin. Keep that incomplete row until the next page has been examined.
 const isPageNumber=t=>/^\d+\s*\/\s*\d+$/.test(t.s);
 const column=x=>x<80||x>=457?-1:x<190?0:x<265?1:x<365?2:3;
 function rowError(row,detail=''){
  return Error('Could not read row '+row.serial+' on page '+row.page+'. '+(detail||'Check the original PDF for missing or unreadable cells.'));
 }
 function validRow(row){
  return /^[A-Za-z0-9][^\s]{0,69}$/.test(row.values[0])&&row.values.every(Boolean);
 }
 function completeSplitRow(row,items,anchors){
  const missing=row.values.map((v,i)=>v?-1:i).filter(i=>i>=0);
  // Never invent a number or guess how several missing cells should be mapped.
  if(missing.length!==1||missing[0]===0)throw rowError(row);
  if(anchors.length&&Number(anchors[0].s)!==row.serial+1)throw rowError(row);
  const top=anchors.length?anchors[0].y-20:100;
  const header=items.filter(t=>/^(SrNo|Bag Number|Bag Type|Closed By|Closed To)$/i.test(t.s));
  const afterHeader=header.length>=5?Math.max(...header.map(t=>t.y))+3:0;
  const leading=items.filter(t=>t.y>afterHeader&&t.y<top&&!isPageNumber(t));
  // Accept one isolated continuation cell, in its usual column or reflowed
  // to the left margin. Titles, summaries, and the next row are not cell data.
  const oneCell=leading.length&&(leading.every(t=>column(t.x)===missing[0])||leading.every(t=>t.x>=20&&t.x<190));
  const value=joined(leading);
  if(!oneCell||!/[A-Za-z]/.test(value)||value.length>140||/Regular Mail List|Department of Posts|Bag Count|Total bags|Supervisor|Schedule ID/i.test(value)){
   throw rowError(row,'The page-break continuation is missing or ambiguous. Check the original PDF.');
  }
  row.values[missing[0]]=value;
  if(!validRow(row))throw rowError(row);
 }
 async function read(bytes,options={}){
  const task=pdfjsLib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:true});
  const pdf=await task.promise,rows=[],printedTotals=[],metadata=[];let currentMailId='';
  const append=row=>{rows.push([row.serial,...row.values]);metadata.push({page:row.page,row:row.serial,mailListId:row.mailListId||''});};
  try{
   if(pdf.numPages>200)throw Error('Use a PDF with no more than 200 pages.');
   let recognized=false,pending=null;
   for(let n=1;n<=pdf.numPages;n++){
    const page=await pdf.getPage(n),vp=page.getViewport({scale:1}),content=await page.getTextContent();
    const items=content.items.filter(t=>t.str?.trim()).map(t=>({s:t.str.trim(),x:(t.transform[4]+t.width/2)*595.28/vp.width,y:vp.height-t.transform[5]}));
    const text=items.map(t=>t.s).join(' ');
    const mailIds=[...text.matchAll(/Mail\s*List\s*ID\s*:\s*(\d+)/gi)].map(m=>m[1]);
    if(options.details&&new Set(mailIds).size>1)throw Error('Multiple mail lists on one page. Split them into separate PDFs before importing.');
    if(mailIds.length){if(options.details&&currentMailId&&currentMailId!==mailIds[0])throw Error('This PDF contains different Mail List IDs. Import each mail list as a separate PDF.');currentMailId=mailIds[0];}
    if(/SrNo/i.test(text)&&/Bag\s*Number/i.test(text)&&/Closed\s*To/i.test(text))recognized=true;
    for(const m of text.matchAll(/\bTotal\s+bags\s*:?\s*(\d+)\b/gi))printedTotals.push(Number(m[1]));
    const anchors=items.filter(t=>t.x<80&&/^\d+$/.test(t.s)).sort((a,b)=>a.y-b.y);
    if(pending){
     completeSplitRow(pending,items,anchors);
     append(pending);
     pending=null;
    }
    for(let i=0;i<anchors.length;i++){
     const a=anchors[i],top=i?(a.y+anchors[i-1].y)/2:a.y-20,bottom=i+1<anchors.length?(a.y+anchors[i+1].y)/2:a.y+20;
     const cells=[[],[],[],[]];
     for(const t of items){
      const c=column(t.x);
      if(isPageNumber(t)||t.y<=top||t.y>=bottom||c<0)continue;
      cells[c].push(t);
     }
     const row={serial:Number(a.s),page:n,mailListId:currentMailId,values:cells.map(joined)};
     if(validRow(row))append(row);
     else{
      const missing=row.values.map((v,c)=>v?-1:c).filter(c=>c>=0);
      const atPageBreak=i===anchors.length-1&&vp.height-a.y<70&&n<pdf.numPages;
      if(!atPageBreak||missing.length!==1||missing[0]===0||!/^[A-Za-z0-9][^\s]{0,69}$/.test(row.values[0]))throw rowError(row);
      pending=row;
     }
    }
   }
   if(pending)throw rowError(pending);
   if(!recognized||!rows.length)throw Error('No supported mail-list table found. Use the original text PDF, not a scan/photo.');
   for(let i=0;i<rows.length;i++)if(rows[i][0]!==i+1)throw Error('Serial numbers are missing or repeated. Check the PDF before converting.');
   if(printedTotals.some(total=>total!==rows.length))throw Error('Read '+rows.length+' bags, but the PDF total differs. Check the PDF before converting.');
   return options.details?{rows,metadata,printedTotals}:rows;
  }finally{await pdf.destroy();}
 }
 const xml=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 async function excel(rows){const z=new JSZip();z.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');z.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');z.file('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Bag List" sheetId="1" r:id="rId1"/></sheets></workbook>');z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');z.file('xl/worksheets/sheet1.xml','<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>'+[9,24,16,32,36].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+[headings,...rows].map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,c)=>'<c r="'+String.fromCharCode(65+c)+(i+1)+'"'+(i&&c===0?'><v>'+v+'</v>':' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is>')+'</c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:E'+(rows.length+1)+'"/></worksheet>');return z.generateAsync({type:'uint8array'});}
 return {read,excel,headings};
})();
function renderTools(){
 $('#view').innerHTML='<div class="panel"><h2>PDF to Excel</h2><p>Upload one or several Regular Mail List PDFs. Works offline with text PDFs in the supplied layout; scanned photos need OCR first.</p><label>Mail-list PDFs<input id="toolPDF" type="file" accept=".pdf" multiple></label><p>Columns: SrNo, Bag Number, Bag Type, Closed By, Closed To. Combined output keeps every row in selected-file order and renumbers SrNo; repeated bags are retained.</p><div id="toolResult"></div></div>';
 let generation=0;
 $('#toolPDF').onchange=()=>run(async()=>{
  const files=Array.from($('#toolPDF').files),token=++generation,result=$('#toolResult');if(!files.length){result.textContent='';return;}
  const results=[],errors=[];
  for(let i=0;i<files.length;i++){
   if(token!==generation||!result.isConnected)return;
   result.textContent='Reading PDF '+(i+1)+' of '+files.length+'…';
   try{if(files[i].size>25*1024*1024)throw Error('PDF must be below 25 MB.');results.push({name:files[i].name,rows:await PDFExcel.read(new Uint8Array(await files[i].arrayBuffer()))});}
   catch(e){errors.push(files[i].name+': '+e.message);}
  }
  if(token!==generation||!result.isConnected)return;
  const combined=results.flatMap(r=>r.rows).map((r,i)=>[i+1,...r.slice(1)]);
  result.innerHTML=errors.map(e=>'<p class="warning">'+esc(e)+'</p>').join('')+'<p><strong>'+results.length+' of '+files.length+' PDFs converted · '+combined.length+' rows.</strong></p>'+(errors.length?'<p>Failed files are excluded from downloads. Review the errors before using the combined file.</p>':'')+(results.length?'<button id="toolSeparate">Download separate Excel files (ZIP)</button> <button id="toolCombined" class="primary">Download combined Excel</button><p>Review the extracted names below before using these files.</p>':'')+results.map((r,i)=>'<details><summary>'+esc(r.name)+' — '+r.rows.length+' rows</summary><button data-tool-download="'+i+'">Download this Excel</button><div class="tablewrap"><table><thead><tr>'+PDFExcel.headings.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+r.rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>').join('');
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if(!results.length)return;
  $('#toolCombined').onclick=()=>run(async()=>download(await PDFExcel.excel(combined),'Combined_Bag_List.xlsx',mime));
  $('#toolSeparate').onclick=()=>run(async()=>{const zip=new JSZip();for(let i=0;i<results.length;i++)zip.file(String(i+1).padStart(2,'0')+'_'+safeName(results[i].name.replace(/\.pdf$/i,''))+'.xlsx',await PDFExcel.excel(results[i].rows));download(await zip.generateAsync({type:'uint8array'}),'Converted_Excel_Files.zip','application/zip');});
  result.querySelectorAll('[data-tool-download]').forEach(b=>b.onclick=()=>run(async()=>{const r=results[Number(b.dataset.toolDownload)];download(await PDFExcel.excel(r.rows),safeName(r.name.replace(/\.pdf$/i,''))+'.xlsx',mime);}));
 });
}
