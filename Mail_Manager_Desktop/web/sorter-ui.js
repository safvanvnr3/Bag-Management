/* One integrated page. Reuses S.routes/S.offices/S.aliases; no second master or MMS Settings. */
'use strict';
let sorterBatch=null,sorterSet='',sorterBatches=[],sorterRecordPage=0,sorterFilter='',sorterFind='',sorterRenderToken=0;
const sorterEmpty=()=>({files:[],rows:[],choices:{},header:{}});
const sorterCall=(operation,p={})=>api('sorter',{operation,setId:S.id,...p});
async function renderSorter(){
 const token=++sorterRenderToken,sid=S.id;
 $('#view').innerHTML='<section class="panel"><p>Opening MMS Bag Sorter…</p></section>';
 if(sorterSet!==sid){sorterBatch=null;sorterSet=sid;sorterFilter='';sorterFind='';sorterRecordPage=0;}
 const list=await sorterCall('list');try{sorterAptOff=await api('apt-routes');}catch{sorterAptOff={};}if(token!==sorterRenderToken||page!=='sorter'||S.id!==sid)return;
 sorterBatches=list;const id=list.some(b=>b.id===sorterBatch?.id)?sorterBatch.id:list[0]?.id;
 const loaded=id?await sorterCall('get',{batchId:id}):null;
 if(token!==sorterRenderToken||page!=='sorter'||S.id!==sid)return;
 sorterBatch=loaded;drawSorter();
}
let sorterApt=true;try{sorterApt=localStorage.getItem('sorter-apt')!=='off';}catch{}
let sorterAptOff={};
// v2.5.1: ON -> VENGARA / VELIMUKKU; OFF -> the MMS the admin chose for each APT office (else the office master).
function sorterMaster(){return sorterApt?MMSSorter.aptMaster(S):MMSSorter.routeOverride(S,Object.fromEntries(MMSSorter.APT_OFFICES.map(k=>[k,sorterAptOff[k]||''])));}
function sorterModel(){return MMSSorter.view(sorterBatch||sorterEmpty(),sorterMaster());}
function sorterBlocked(m=sorterModel()){return m.review>0||sorterBatch?.files.some(f=>f.error);}
function drawSorter(){
 if(page!=='sorter')return;
 const batch=sorterBatch||sorterEmpty(),m=sorterModel(),failedFiles=batch.files.filter(f=>f.error),blocked=sorterBlocked(m);
 $('#view').innerHTML=`<div id="sorterRoot">
 <section class="panel sorter-top"><div><h2>Sort bags by MMS</h2><p class="hint">Uses the current set’s existing MMS / office master. Sorter batches are saved separately from Bag Entry.</p></div><div class="toolbar"><button id="sorterNew">New Batch</button><button id="sorterCount" ${!m.accepted.length||blocked?'disabled':''}>Download Count PDF</button><button id="sorterMail" ${!m.accepted.length||blocked?'disabled':''}>Create Mail List</button><button class="primary" id="sorterAdd">+ Add Excel / PDF Files</button></div>
 <input id="sorterFilesInput" type="file" accept=".xlsx,.xlsm,.csv,.pdf" multiple hidden>
 <div class="sorter-batch"><label>Saved batch for this set<select id="sorterSelect"><option value="">${sorterBatches.length?'Choose a saved batch':'No batch yet — add files to begin'}</option>${sorterBatches.map(b=>`<option value="${esc(b.id)}" ${b.id===sorterBatch?.id?'selected':''}>${esc(b.name)}</option>`).join('')}</select></label><p class="hint">${esc(sorterBatch?.created?.replace('T',' ')||'Excel: 15 MB/file · PDF: 25 MB/file')}<br>Files and corrections are saved on this computer.</p></div></section>
 <div class="sorter-stats">${[[m.accepted.length,'Accepted unique bags'],[batch.files.filter(f=>!f.error).length,'Imported files'],[m.duplicates,'Duplicate occurrences'],[m.review+m.unmatched.length+failedFiles.length,'Needs attention']].map(([n,t])=>`<div><strong>${n}</strong><span>${t}</span></div>`).join('')}</div>
 ${blocked?'<p class="warning">Exports are paused: review invalid rows, conflicting duplicates or failed files below. No unresolved row is silently included.</p>':''}
 <div class="sorter-grid"><section class="panel"><div class="panel-top"><h2>MMS groups</h2><label class="time-toggle apt-toggle" title="Tirurangadi SO, TanurMBR SO, Parpanangadi SO → VENGARA; Abdurahiman Nagar SO → VELIMUKKU"><input type="checkbox" role="switch" id="sorterApt" ${sorterApt?'checked':''}> For Despatching in APT</label></div><p class="hint">Copy: one bag number per line. ${(sorterApt?'APT ON: ':'APT OFF (Admin > APT offices): ')+esc(sorterMaster().apt.found.join(', ')||'none of the APT offices are in the office master')}</p><div></div><div class="tablewrap sorter-groups"><table><thead><tr><th>MMS name</th><th>Bag count</th><th>Actions</th></tr></thead><tbody>${m.groups.map(g=>`<tr><td><strong>${esc(g.name)}</strong><small>${new Set(g.rows.map(r=>r.officeId)).size} offices with bags</small></td><td><span class="sorter-count">${g.rows.length}</span></td><td class="sorter-actions"><button data-sorter-copy="${esc(g.id)}" ${!g.rows.length||blocked?'disabled':''}>Copy</button><button data-sorter-csv="${esc(g.id)}" ${!g.rows.length||blocked?'disabled':''}>CSV</button></td></tr>`).join('')}</tbody></table></div><div class="sorter-total">Matched: <strong>${m.accepted.length-m.unmatched.length}</strong> &nbsp; Unmatched: <strong>${m.unmatched.length}</strong> &nbsp; Grand total: <strong>${m.accepted.length}</strong></div></section>
 <section class="panel sorter-search"><h2>Scan &amp; find a bag</h2><p class="hint">Search the selected sorter batch.</p><form id="sorterScanForm"><label>Bag Number<input id="sorterScan" value="${esc(sorterFind)}" placeholder="ABC1234567890" maxlength="100" autocomplete="off" spellcheck="false"></label><button class="primary">Find</button></form><div id="sorterSearchResult" aria-live="polite"></div></section></div>
 <details class="panel sorter-review" ${m.review||m.unmatched.length||failedFiles.length?'open':''}><summary>Review &amp; import details · ${batch.rows.length} source rows</summary><div id="sorterReview"></div></details>
 <details class="panel"><summary>Uploaded files · ${batch.files.length}</summary><div class="tablewrap"><table><thead><tr><th>File</th><th>Read rows</th><th>Status</th><th></th></tr></thead><tbody>${batch.files.map(f=>`<tr><td>${esc(f.name)}</td><td>${f.count}</td><td>${f.error?'<span class="error">'+esc(f.error)+'</span>':'Saved'}</td><td><button class="small" data-sorter-remove="${esc(f.id)}">Remove file</button></td></tr>`).join('')||'<tr><td colspan="4">No files imported.</td></tr>'}</tbody></table></div><p class="hint">Choose several files at once. Supported PDF: original text-based Regular Mail List, one Mail List ID per PDF. Scanned photos need OCR first.</p></details>
 <details class="panel"><summary>Bag records · ${m.accepted.length} unique</summary><label>Filter bag / office / MMS<input id="sorterFilter" value="${esc(sorterFilter)}" placeholder="Filter accepted records"></label><div id="sorterRecords"></div></details>
 </div>`;
 $('#sorterAdd').onclick=()=>$('#sorterFilesInput').click();$('#sorterFilesInput').onchange=e=>run(()=>sorterImport([...e.target.files]));$('#sorterNew').onclick=sorterNewModal;
 $('#sorterSelect').onchange=e=>{const id=e.target.value;if(!id)return;run(()=>sorterBusy(async()=>{sorterBatch=await sorterCall('get',{batchId:id});sorterRecordPage=0;sorterFind='';}));};
 $('#sorterCount').onclick=()=>run(()=>sorterGenerate('counts'));$('#sorterMail').onclick=sorterMailModal;$('#sorterApt').onchange=e=>{sorterApt=e.target.checked;try{localStorage.setItem('sorter-apt',sorterApt?'on':'off');}catch{}drawSorter();notice('For Despatching in APT '+(sorterApt?'ON':'OFF')+'. MMS counts, Copy, CSV and PDFs updated.');};
 $$('[data-sorter-copy]').forEach(b=>b.onclick=()=>run(()=>sorterCopy(b.dataset.sorterCopy)));
 $$('[data-sorter-csv]').forEach(b=>b.onclick=()=>{const g=sorterModel().groups.find(g=>g.id===b.dataset.sorterCsv);download(MMSSorter.csv(g.rows),safeName(g.name+'_'+S.date+'_Bags.csv'),'text/csv;charset=utf-8');notice(g.rows.length+' bag numbers exported for '+g.name+'.');});
 $('#sorterScanForm').onsubmit=e=>{e.preventDefault();sorterFind=$('#sorterScan').value.trim().toUpperCase();$('#sorterScan').value=sorterFind;sorterSearch();$('#sorterScan').select();};$('#sorterScan').oninput=e=>{e.target.value=e.target.value.toUpperCase();};
 $('#sorterFilter').oninput=e=>{sorterFilter=e.target.value;sorterRecordPage=0;sorterRecords();};
 $$('[data-sorter-remove]').forEach(b=>b.onclick=()=>run(()=>sorterRemoveFile(b.dataset.sorterRemove)));
 sorterReview();sorterRecords();if(sorterFind)sorterSearch();
}
async function sorterBusy(fn){
 if(loading||printing||draining||staging)throw Error('Wait for the current operation to finish.');
 loading=true;$$('#sorterRoot button,#sorterRoot input,#sorterRoot select').forEach(el=>el.disabled=true);
 try{return await fn();}finally{loading=false;if(page==='sorter')drawSorter();}
}
async function sorterSave(next){sorterBatch=await sorterCall('save',{batchId:next.id,batch:next});sorterBatches=await sorterCall('list');}
async function sorterEnsureBatch(){if(!sorterBatch){sorterBatch=await sorterCall('new',{name:(S.date+' / '+S.name+' - Batch '+(sorterBatches.length+1)).slice(0,120)});sorterBatches=await sorterCall('list');}}
function sorterNewModal(){modal('New sorter batch',`<p>The existing batch remains saved. This does not start a new Mail Manager set.</p><form id="sorterNewForm"><label>Batch name<input id="sorterBatchName" maxlength="120" value="${esc(S.date+' / '+S.name+' - Batch '+(sorterBatches.length+1))}" required></label><div class="actions"><button class="primary">Create batch</button></div></form>`);$('#sorterNewForm').onsubmit=e=>{e.preventDefault();run(async()=>{const name=$('#sorterBatchName').value.trim();await sorterBusy(async()=>{sorterBatch=await sorterCall('new',{name});sorterBatches=await sorterCall('list');sorterRecordPage=0;sorterFind='';});closeModal();notice('New sorter batch created.');});};}
async function sorterImport(files){
 if(!files.length)return;let skipped=0,added=0,errors=0;
 await sorterBusy(async()=>{
  await sorterEnsureBatch();const next=clone(sorterBatch);
  if(next.files.length+files.length>500)throw Error('Use no more than 500 files per batch.');
  for(let i=0;i<files.length;i++){
   const file=files[i],pdf=/\.pdf$/i.test(file.name),kind=pdf?'PDF':/\.csv$/i.test(file.name)?'CSV':'Excel';
   const source={id:uid(),name:file.name.slice(0,250),kind,count:0,error:'',hash:'0'.repeat(64)};
   notice('Reading file '+(i+1)+' of '+files.length+': '+file.name);
   try{
    if(file.size>(pdf?25:15)*1024*1024)throw Error('File exceeds the '+(pdf?25:15)+' MB limit.');
    const bytes=new Uint8Array(await file.arrayBuffer());source.hash=sha256Hex(bytes);
    if(next.files.some(f=>f.hash===source.hash&&!f.error)){skipped++;continue;}
    let rows;
    if(pdf){const parsed=await PDFExcel.read(bytes,{details:true});rows=parsed.rows.map((r,j)=>({bag:r[1].toUpperCase(),type:r[2],from:r[3],to:r[4],...parsed.metadata[j]}));}
    else rows=MMSSorter.parseExcel(await MailImport.load(file,{preferBagReceive:true}));
    if(next.rows.length+rows.length>50000)throw Error('Batch limit: 50,000 source rows. Start another batch.');
    for(const r of rows){for(const field of ['bag','from','to','mailListId','type']){r[field]=MMSSorter.clean(r[field]);if(r[field].length>500)throw Error('A source field is longer than 500 characters. Review the file.');}}
    source.count=rows.length;next.rows.push(...rows.map(r=>({...r,id:uid(),fileId:source.id})));added+=rows.length;
    // A successful retry replaces a failed-file marker with the same byte content.
    next.files=next.files.filter(f=>!f.error||f.hash!==source.hash);
   }catch(e){source.error=String(e.message||e).replace(/[\x00-\x1f\x7f]/g,' ').slice(0,1000);errors++;}
   next.files.push(source);
  }
  await sorterSave(next);sorterRecordPage=0;
 });
 notice('Saved '+added+' source rows. '+skipped+' already-imported files skipped.'+(errors?' '+errors+' files need review.':''),errors>0);
}
async function sorterRemoveFile(id){const f=sorterBatch.files.find(f=>f.id===id);if(!f||!confirm('Remove '+f.name+' from this sorter batch? The source file and Bag Entry are not changed.'))return;
 await sorterBusy(async()=>{const next=clone(sorterBatch);next.files=next.files.filter(f=>f.id!==id);next.rows=next.rows.filter(r=>r.fileId!==id);const ids=new Set(next.rows.map(r=>r.id));for(const [bag,v] of Object.entries(next.choices))if(v!=='exclude'&&!ids.has(v))delete next.choices[bag];await sorterSave(next);});notice('File removed from this sorter batch.');}
function sorterSource(r){const f=sorterBatch?.files.find(f=>f.id===r.fileId);return (f?.name||'Source file')+(r.page?' · Page '+r.page:'')+' · Row '+r.row;}
function sorterSearch(){
 const box=$('#sorterSearchResult'),rows=(sorterBatch?.rows||[]).filter(r=>MMSSorter.bag(r.bag)===sorterFind);if(!sorterFind){box.textContent='Scan or enter a bag number.';return;}
 if(!rows.length){box.innerHTML='<p class="warning">Bag not found in this sorter batch.</p>';return;}
 const m=sorterModel(),accepted=m.accepted.find(r=>r.bag===sorterFind),conflict=m.conflicts.some(r=>r.bag===sorterFind);
 box.innerHTML=(conflict?'<p class="warning">Conflicting source details — choose a record in Review below.</p>':accepted?'':'<p class="warning">This bag is excluded or needs review.</p>')+rows.map(r=>`<div class="sorter-found"><dl><dt>Bag Number</dt><dd class="numbers">${esc(r.bag)}</dd><dt>From / Closed By</dt><dd>${esc(r.from)||'Not available in source'}</dd><dt>Closed To</dt><dd>${esc(r.to)||'Not available in source'}</dd><dt>Mail List ID</dt><dd>${esc(r.mailListId)||'Not available in source'}</dd><dt>MMS</dt><dd>${esc(accepted?.routeName||'Not assigned')}</dd></dl><p class="hint">${esc(sorterSource(r))}${r.original?' · corrected record (original retained)':''}${r.excluded?' · excluded':''}</p></div>`).join('');
}
function sorterReview(){
 const m=sorterModel(),batch=sorterBatch||sorterEmpty();
 $('#sorterReview').innerHTML=`<p class="hint">${m.duplicates} repeated occurrences count once. ${m.excluded.length} source rows excluded. Master matches are recalculated from this set’s existing office list.</p>`+
 (m.invalid.length?'<h3>Invalid / incomplete rows</h3>'+m.invalid.slice(0,100).map(r=>`<p>${esc(r.bag||'(missing bag number)')} — ${esc(r.issue)} <button class="small" data-sorter-edit="${esc(r.id)}">Review row</button><small class="hint"> ${esc(sorterSource(r))}</small></p>`).join('')+(m.invalid.length>100?'<p>Showing the first 100. Resolve these to see more.</p>':''):'')+
 (m.conflicts.length?'<h3>Conflicting duplicates</h3>'+m.conflicts.slice(0,100).map(g=>`<p><strong>${esc(g.bag)}</strong> — ${g.rows.length} different source records <button class="small" data-sorter-conflict="${esc(g.bag)}">Choose record</button></p>`).join(''):'')+
 ((m.variants||[]).length?'<h3>Repeated bags with different Mail List ID / Bag Type</h3><p class="hint">Same Closed By and Closed To in every file, so each counts once and stays in its MMS. All source occurrences are shown in Scan &amp; find.</p>'+m.variants.slice(0,100).map(g=>`<p><strong>${esc(g.bag)}</strong> — ${g.rows.length} occurrences${g.mailListIds.length?' · Mail List IDs: '+esc(g.mailListIds.join(', ')):''}</p>`).join(''):'')+
 (m.unmatched.length?'<h3>Unmatched offices</h3><p class="warning">These bags are not in any MMS Copy/CSV. They remain included in the full Mail List and the Unmatched section of Count PDF. Update the existing app master if required.</p>'+[...new Set(m.unmatched.map(r=>r.to))].map(o=>'<p>'+esc(o)+' — '+m.unmatched.filter(r=>r.to===o).length+' bags</p>').join(''):'')+
 (batch.files.some(f=>f.error)?'<h3>Failed files</h3>'+batch.files.filter(f=>f.error).map(f=>'<p class="error">'+esc(f.name)+': '+esc(f.error)+'</p>').join(''):'')+
 (m.excluded.length?'<details><summary>Excluded source rows</summary>'+m.excluded.slice(0,100).map(r=>`<p>${esc(r.bag||'(missing number)')} <button class="small" data-sorter-edit="${esc(r.id)}">Review / restore</button></p>`).join('')+'</details>':'')+
 (!m.review&&!m.unmatched.length&&!batch.files.some(f=>f.error)?'<p class="success">No unresolved import issues.</p>':'');
 $$('[data-sorter-edit]').forEach(b=>b.onclick=()=>sorterEdit(b.dataset.sorterEdit));$$('[data-sorter-conflict]').forEach(b=>b.onclick=()=>sorterConflict(b.dataset.sorterConflict));
}
function sorterEdit(id){const row=sorterBatch.rows.find(r=>r.id===id);if(!row)return;
 modal('Review imported row',`<p class="hint">${esc(sorterSource(row))}. Original values are retained when corrected.</p><form id="sorterEditForm">${[['bag','Bag Number'],['from','From / Closed By'],['to','Closed To'],['mailListId','Mail List ID']].map(([k,l])=>`<label>${l}<input name="${k}" value="${esc(row[k])}" maxlength="500" ${k==='mailListId'?'':'required'}></label>`).join('')}<div class="actions"><button type="button" id="sorterExclude">Exclude row</button><button class="primary">Save / restore row</button></div></form>`);
 $('#sorterEditForm').onsubmit=e=>{e.preventDefault();run(async()=>{const form=new FormData(e.target),next=clone(sorterBatch),r=next.rows.find(x=>x.id===id),old=MMSSorter.bag(r.bag);r.original=r.original||Object.fromEntries(['bag','from','to','mailListId','type'].map(k=>[k,r[k]]));for(const k of ['bag','from','to','mailListId'])r[k]=MMSSorter.clean(form.get(k));r.bag=MMSSorter.bag(r.bag);const problem=MMSSorter.issue(r);if(problem)throw Error(problem);r.excluded=false;delete next.choices[old];delete next.choices[r.bag];await sorterBusy(()=>sorterSave(next));closeModal();notice('Correction saved. Original source values retained.');});};
 $('#sorterExclude').onclick=()=>run(async()=>{const next=clone(sorterBatch);next.rows.find(r=>r.id===id).excluded=true;delete next.choices[MMSSorter.bag(row.bag)];await sorterBusy(()=>sorterSave(next));closeModal();notice('Source row excluded from sorter exports.');});
}
function sorterConflict(number){const g=sorterModel().conflicts.find(g=>g.bag===number);if(!g)return;
 modal('Choose source record: '+number,`<p>Only the selected record will be used in counts and exports. All source occurrences remain available in Bag Search.</p>${g.rows.map(r=>`<div class="sorter-choice"><p><strong>${esc(r.from)}</strong> → <strong>${esc(r.to)}</strong><br>Mail List ID: ${esc(r.mailListId)||'Not available'} · Type: ${esc(r.type)}<br><small>${esc(sorterSource(r))}</small></p><button data-sorter-choice="${esc(r.id)}">Use this record</button></div>`).join('')}<div class="actions"><button data-sorter-choice="exclude">Exclude this bag</button></div>`);
 $$('[data-sorter-choice]').forEach(b=>b.onclick=()=>run(async()=>{const next=clone(sorterBatch);next.choices[number]=b.dataset.sorterChoice;await sorterBusy(()=>sorterSave(next));closeModal();notice('Duplicate decision saved.');}));
}
function sorterRecords(){const all=sorterModel().accepted.filter(r=>!sorterFilter||[r.bag,r.from,r.to,r.routeName,r.mailListId].some(v=>String(v).toLowerCase().includes(sorterFilter.toLowerCase()))),size=75;
 sorterRecordPage=Math.max(0,Math.min(sorterRecordPage,Math.ceil(all.length/size)-1));const start=sorterRecordPage*size,rows=all.slice(start,start+size);
 $('#sorterRecords').innerHTML=`<div class="tablewrap"><table><thead><tr><th>Bag Number</th><th>Closed By</th><th>Closed To</th><th>Mail List ID</th><th>MMS</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td class="numbers">${esc(r.bag)}</td><td>${esc(r.from)}</td><td>${esc(r.to)}</td><td>${esc(r.mailListId)}</td><td>${esc(r.routeName)}</td><td><button class="small" data-sorter-record="${esc(r.id)}">Review</button></td></tr>`).join('')||'<tr><td colspan="6">No records.</td></tr>'}</tbody></table></div><div class="toolbar"><button id="sorterPrev" ${!sorterRecordPage?'disabled':''}>Previous</button><span>${all.length?start+1:0}–${Math.min(start+size,all.length)} of ${all.length}</span><button id="sorterNext" ${start+size>=all.length?'disabled':''}>Next</button></div>`;
 $('#sorterPrev').onclick=()=>{sorterRecordPage--;sorterRecords();};$('#sorterNext').onclick=()=>{sorterRecordPage++;sorterRecords();};$$('[data-sorter-record]').forEach(b=>b.onclick=()=>sorterEdit(b.dataset.sorterRecord));
}
async function sorterCopy(route){const g=sorterModel().groups.find(g=>g.id===route);if(!g?.rows.length||sorterBlocked())return;
 const text=MMSSorter.copyText(g.rows);let copied=false;try{await navigator.clipboard.writeText(text);copied=true;}catch{const field=document.createElement('textarea');field.value=text;field.style.position='fixed';field.style.left='-10000px';document.body.append(field);field.select();copied=document.execCommand('copy');field.remove();}
 if(!copied)throw Error('Clipboard access was blocked. Use CSV, or allow clipboard permission in your browser.');notice(g.rows.length+' bag numbers copied for '+g.name+(sorterApt?' (APT ON)':'')+'. One number per line.');
}
function sorterMailModal(){if(sorterBlocked())return;const h=sorterBatch.header;
 modal('Create Mail List',`<p>Includes all ${sorterModel().accepted.length} accepted unique bags in the selected batch.</p><form id="sorterMailForm"><label>From Office<input name="from" list="fromList" value="${esc(h.from||S.dispatch)}" maxlength="120" required></label><label>To Office<input name="to" value="${esc(h.to||'')}" maxlength="120" required></label><label>Set Date<input name="date" type="date" value="${esc(h.date||S.date)}" required></label><p class="hint">Columns: SlNo, Bag Number, Closed By, Closed To. Header offices do not overwrite original bag details.</p><div class="actions"><button class="primary">Generate Mail List PDF</button></div></form>`);
 $('#sorterMailForm').onsubmit=e=>{e.preventDefault();const data=new FormData(e.target),header={from:data.get('from').trim(),to:data.get('to').trim(),date:data.get('date')};run(async()=>{if(!header.from||!header.to)throw Error('Enter From and To offices.');await sorterBusy(async()=>{const next=clone(sorterBatch);next.header=header;await sorterSave(next);});closeModal();await sorterGenerate('mail',header);});};
}
async function sorterGenerate(kind,header={}){
 if(!sorterBatch||sorterBlocked())throw Error('Resolve import issues before exporting.');
 if(loading||printing||draining)throw Error('Wait for the current operation to finish.');
 printing=true;notice('Preparing '+(kind==='mail'?'Mail List':'MMS count report')+' PDF…');
 try{
  const data=await new Promise((resolve,reject)=>{const worker=new Worker('sorter-pdf-worker.js'),timer=setTimeout(()=>{worker.terminate();reject(Error('PDF generation timed out. Try a smaller batch.'));},120000);
   const finish=()=>{clearTimeout(timer);worker.terminate();};worker.onmessage=e=>{finish();e.data.error?reject(Error(e.data.error)):resolve(e.data.data);};worker.onerror=e=>{finish();reject(Error(e.message||'PDF generation failed.'));};worker.postMessage({kind,batch:clone(sorterBatch),master:{routes:S.routes,offices:sorterMaster().offices,aliases:S.aliases,dispatch:S.dispatch,date:S.date},header});});
  const name=safeName((kind==='mail'?'Mail_List_':'MMS_Count_Report_')+(header.date||S.date)+'_'+sorterBatch.name)+'.pdf';
  modal('PDF ready',`<p>${esc(name)}</p><p>${sorterModel().accepted.length} unique bags. Download the PDF, or open it to print.</p><div class="actions"><button id="sorterDownloadPDF">Download PDF</button><button class="primary" id="sorterOpenPDF">Open PDF / Print</button></div>`);
  $('#sorterDownloadPDF').onclick=()=>download(data,name,'application/pdf');$('#sorterOpenPDF').onclick=()=>{const url=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),300000);};
  notice('PDF ready. Use Download PDF to keep a copy.');
 }finally{printing=false;}
}
