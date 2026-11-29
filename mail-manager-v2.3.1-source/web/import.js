window.MailImport=(()=>{
 const MAX_ROWS=20000,MAX_COLS=300;
 function csv(text){
  text=text.replace(/^\uFEFF/,'');let rows=[],row=[],v='',quoted=false,closed=false;
  const field=()=>{row.push(v);v='';closed=false;if(row.length>MAX_COLS)throw Error('Limit: 300 source columns.');};
  const finish=()=>{field();rows.push(row);row=[];if(rows.length>MAX_ROWS)throw Error('Limit: 20,000 source rows.');};
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(quoted){if(c==='"'){if(text[i+1]==='"'){v+='"';i++;}else{quoted=false;closed=true;}}else v+=c;continue;}
   if(c===','){field();continue;}
   if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;finish();continue;}
   if(closed){if(c===' '||c==='\t')continue;throw Error('CSV has unexpected text after a closing quote.');}
   if(c==='"'){if(v.length)throw Error('CSV has a misplaced quote. Put quotes around the complete field.');quoted=true;}else v+=c;
  }
  if(quoted)throw Error('CSV has an unclosed quote.');
  if(v||row.length||closed)finish();return rows;
 }
 function xml(s){const doc=new DOMParser().parseFromString(s,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid Excel XML.');return doc;}
 const tags=(n,name)=>Array.from(n.getElementsByTagNameNS('*',name));
 async function load(file,options={}){
  if(file.size>15*1024*1024)throw Error('Choose a file smaller than 15 MB.');
  if(/\.csv$/i.test(file.name))return csv(await file.text());
  if(!/\.(xlsx|xlsm)$/i.test(file.name))throw Error('Use .xlsx, .xlsm or CSV. In Excel 2007, save .xls as .xlsx first.');
  const zip=await JSZip.loadAsync(await file.arrayBuffer());let expanded=0;
  async function read(path){const f=zip.file(path);if(!f)throw Error('Missing Excel component: '+path);const text=await f.async('string');expanded+=text.length;if(expanded>40*1024*1024)throw Error('Workbook is too large to import.');return xml(text);}
  const wb=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels'),sheets=tags(wb,'sheet');
  const chosen=options.preferBagReceive?sheets.find(x=>x.getAttribute('name').trim().toLowerCase()==='bagreceive')||sheets[0]:options.preferSheet2===false?sheets[0]:sheets.find(x=>x.getAttribute('name').toLowerCase()==='sheet2')||sheets[0];
  if(!chosen)throw Error('No worksheets found.');
  const relId=chosen.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||chosen.getAttribute('r:id');
  const rel=tags(rels,'Relationship').find(x=>x.getAttribute('Id')===relId);
  if(!rel||rel.getAttribute('TargetMode')==='External')throw Error('Worksheet link missing or external.');
  const target=rel.getAttribute('Target'),parts=[];
  for(const part of (target.startsWith('/')?target.slice(1):'xl/'+target).split('/')){if(part==='..')parts.pop();else if(part&&part!=='.')parts.push(part);}
  const sheet=await read(parts.join('/')),strings=[];
  if(zip.file('xl/sharedStrings.xml')){const shared=await read('xl/sharedStrings.xml');for(const si of tags(shared,'si'))strings.push(tags(si,'t').filter(x=>x.parentNode?.localName!=='rPh').map(x=>x.textContent).join(''));}
  const rows=[];
  rows.excelDate1904=['1','true'].includes(tags(wb,'workbookPr')[0]?.getAttribute('date1904'));
  let lastRow=-1;
  for(const node of tags(sheet,'row')){
   const r=node.hasAttribute('r')?Number(node.getAttribute('r'))-1:lastRow+1;lastRow=r;
   if(!Number.isInteger(r)||r<0)throw Error('Invalid Excel row number.');
   if(r>=MAX_ROWS)throw Error('Limit: 20,000 source rows.');
   const row=[];let lastCol=-1;
   for(const cell of tags(node,'c')){
    const address=cell.hasAttribute('r')?cell.getAttribute('r'):'',letters=address.match(/^[A-Z]+/);if(address&&!letters)throw Error('Invalid Excel cell address.');
    let col=0;if(letters){for(const l of letters[0])col=col*26+l.charCodeAt(0)-64;col--;}else col=lastCol+1;lastCol=col;
    if(col>=MAX_COLS)throw Error('Limit: 300 source columns.');
    const type=cell.getAttribute('t'),val=tags(cell,'v')[0],formula=tags(cell,'f').length;let v=val?val.textContent:'';
    if(type==='e')throw Error('Excel formula error at '+address);
    if(formula&&(!val||(type!=='str'&&!v.trim())))throw Error('Open and save this workbook in Excel to recalculate its formulas ('+address+').');
    if(type==='s'){const i=Number(v);if(!v.trim()||!Number.isInteger(i)||i<0||i>=strings.length)throw Error('Invalid Excel text reference at '+address);v=strings[i];}
    else if(type==='inlineStr')v=tags(cell,'t').map(x=>x.textContent).join('');
    row[col]=v;
   }
   rows[r]=row;
  }
  return rows;
 }
 return {load,csv};
})();
