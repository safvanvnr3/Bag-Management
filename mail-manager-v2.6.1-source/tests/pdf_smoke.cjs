// Pure PDF-library check; no browser automation or network dependency.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
global.window=global;
const web=path.resolve(__dirname,'../web');
global.PDFLib=require(web+'/vendor/pdf-lib.min.js');
for(const f of ['pdf-style.js','sha256.js','bag-rules.js','fonts.js','pdf.js'])vm.runInThisContext(fs.readFileSync(web+'/'+f,'utf8'));
const source=fs.readFileSync(web+'/app.js','utf8');
vm.runInThisContext(source.slice(source.indexOf('function pdfSession('),source.indexOf('function workerPDF(')));
const input=JSON.parse(fs.readFileSync(0,'utf8'));
if(input.rows)assert(BagRules.importStatus(input.state,input.rows).every(r=>r.status==='Already counted'));
const s=pdfSession(input.state);
assert.equal(BagRules.coveringDestination(s,s.offices[0]),'Kodurmalabar SO (BLOOD - 2)');
MailPDF.build(s,'r1').then(bytes=>{fs.writeFileSync(process.argv[2],bytes);console.log('PDF generated; JS duplicate rules agree with SQLite receipts.');}).catch(e=>{console.error(e);process.exitCode=1;});
