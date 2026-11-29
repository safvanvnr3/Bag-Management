// Developer test helper: execute the real PDF reader and Bag entry mapper.
// Supplied PDFs and converted data stay outside the application package.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=process.argv[2],files=process.argv.slice(3);
global.window=global;
global.S=JSON.parse(fs.readFileSync(0,'utf8'));
global.scope='mms';
global.pdfjsLib=require(root+'/web/vendor/pdf.min.js');
pdfjsLib.GlobalWorkerOptions.workerSrc=root+'/web/vendor/pdf.worker.min.js';
global.JSZip=require(root+'/web/vendor/jszip.min.js');
for(const file of ['sha256.js','bag-rules.js','pdf-excel.js'])vm.runInThisContext(fs.readFileSync(root+'/web/'+file,'utf8'),{filename:file});
const app=fs.readFileSync(root+'/web/app.js','utf8');
vm.runInThisContext(app.split('\n').find(line=>line.startsWith('const uid=')));
vm.runInThisContext(app.slice(app.indexOf('function routeName('),app.indexOf('function officeList(')));
vm.runInThisContext(app.slice(app.indexOf('function parseRows('),app.indexOf('function uploadModal(')));

(async()=>{
 assert(files.length,'Supply one or more PDF paths.');fs.mkdirSync(out,{recursive:true});
 const converted=[],records=[];
 for(const [i,file] of files.entries()){
  const excelRows=await PDFExcel.read(new Uint8Array(fs.readFileSync(file)));
  const rows=parseRows([PDFExcel.headings,...excelRows],'t11',S.dispatch,path.basename(file));
  const issues=importStatus(rows).filter(row=>row.error);
  assert.equal(issues.length,0,JSON.stringify(issues.map(row=>({office:row.rawOffice,error:row.error}))));
  const xlsx=String(i+1)+'.xlsx';fs.writeFileSync(path.join(out,xlsx),await PDFExcel.excel(excelRows));
  converted.push({file:path.basename(file),xlsx,excelRows,rows});records.push(...excelRows);
 }
 const combined=records.map((row,i)=>[i+1,...row.slice(1)]);
 fs.writeFileSync(path.join(out,'combined.xlsx'),await PDFExcel.excel(combined));
 const zip=new JSZip();
 for(const result of converted)zip.file(result.xlsx,fs.readFileSync(path.join(out,result.xlsx)));
 fs.writeFileSync(path.join(out,'separate.zip'),await zip.generateAsync({type:'uint8array'}));
 process.stdout.write(JSON.stringify({converted,combined}));
})().catch(error=>{console.error(error);process.exitCode=1;});
