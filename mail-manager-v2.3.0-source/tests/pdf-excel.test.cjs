const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../web/pdf-excel.js'), 'utf8');

// Synthetic coordinates reproduce APT pagination without retaining user files.
const item = (s, x, y) => ({str:s, width:0, transform:[1,0,0,1,x,842-y]});
const headers = (y=180) => ['SrNo','Bag Number','Bag Type','Closed By','Closed To'].map((s,i)=>item(s,[55,135,225,315,410][i],y));
const row = (n,y,missing=[]) => [String(n),'TEST'+n,'PL','Origin PH','Office '+n+' SO'].flatMap((s,i)=>missing.includes(i)?[]:[item(s,[55,135,225,315,410][i],y)]);
function parser(pages){
 let destroyed=false;
 const context=vm.createContext({window:{},pdfjsLib:{getDocument:()=>({promise:Promise.resolve({
  numPages:pages.length,
  getPage:async n=>({getViewport:()=>({width:595.28,height:842}),getTextContent:async()=>({items:pages[n-1]})}),
  destroy:async()=>{destroyed=true;}
 })})}});
 vm.runInContext(source,context);
 return {read:async options=>JSON.parse(JSON.stringify(await context.window.PDFExcel.read(new Uint8Array(),options))),destroyed:()=>destroyed};
}

test('destination reflowed to left margin joins the previous page; footer excluded',async()=>{
 const p=parser([
  [...headers(),...row(1,400),...row(2,811,[4]),item('1 / 2',298,789)],
  [item('Longoffice-',85,33),item('name SO',80,46),...row(3,76),item('Total bags 3',120,120)]
 ]);
 const rows=await p.read();
 assert.deepEqual(rows,[[1,'TEST1','PL','Origin PH','Office 1 SO'],[2,'TEST2','PL','Origin PH','Longofficename SO'],[3,'TEST3','PL','Origin PH','Office 3 SO']]);
 assert(p.destroyed());
});

test('continuation in the original destination column also works',async()=>{
 const p=parser([[...headers(),...row(1,811,[4])],[item('Nextpage SO',410,33),...row(2,70)]]);
 assert.equal((await p.read())[0][4],'Nextpage SO');
});

test('a single missing closing-office cell can continue after repeated headings',async()=>{
 const p=parser([[...headers(),...row(1,811,[3])],[...headers(18),item('Origin RMS',315,33),...row(2,70)]]);
 assert.equal((await p.read())[0][3],'Origin RMS');
});

test('normal multiline first-row names remain with that row',async()=>{
 const p=parser([[...headers(),...row(1,811)],[...row(2,39,[4]),item('Split-',410,33),item('name SO',410,46)]]);
 assert.equal((await p.read())[1][4],'Splitname SO');
});

test('missing continuation does not steal the next row destination',async()=>{
 const p=parser([[...headers(),...row(1,811,[4])],[...row(2,39)]]);
 await assert.rejects(p.read,/row 1 on page 1.*missing or ambiguous/);
 assert(p.destroyed());
});

test('ambiguous multiple-column text cannot fill the missing cell',async()=>{
 const p=parser([[...headers(),...row(1,811,[4])],[item('Origin PH',315,33),item('Office SO',410,33),...row(2,70)]]);
 await assert.rejects(p.read,/ambiguous/);
});

test('missing cells in the middle of a page still fail',async()=>{
 const p=parser([[...headers(),...row(1,400,[4]),...row(2,440)]]);
 await assert.rejects(p.read,/row 1 on page 1/);
});

test('missing bag numbers and multiple absent cells are not guessed',async()=>{
 for(const missing of [[1],[3,4]]){
  const p=parser([[...headers(),...row(1,811,missing)],[item('Office SO',80,33),...row(2,70)]]);
  await assert.rejects(p.read,/row 1 on page 1/);
 }
});

test('a missing continuation on the last page fails',async()=>{
 const p=parser([[...headers(),...row(1,811,[4])]]);
 await assert.rejects(p.read,/row 1 on page 1/);
});

test('serial gaps and repeated serials are rejected',async()=>{
 for(const serial of [1,3]){
  const p=parser([[...headers(),...row(1,400),...row(serial,440)]]);
  await assert.rejects(p.read,/Serial numbers are missing or repeated/);
 }
});

test('printed total must equal the number of extracted bags',async()=>{
 const p=parser([[...headers(),...row(1,400),item('Total bags 2',120,450)]]);
 await assert.rejects(p.read,/PDF total differs/);
});

test('scan/photo pages still report an unsupported PDF',async()=>{
 const p=parser([[]]);
 await assert.rejects(p.read,/original text PDF/);
 assert(p.destroyed());
});

test('ordinary duplicate bag numbers remain as separate source rows in Tools',async()=>{
 const duplicate=row(2,440);duplicate[1].str='TEST1';
 const p=parser([[...headers(),...row(1,400),...duplicate]]);
 const rows=await p.read();assert.equal(rows.length,2);assert.equal(rows[0][1],rows[1][1]);
});

test('sorter metadata keeps the original page and Mail List ID for a split row',async()=>{
 const p=parser([
  [item('Mail List ID : 296761892',200,50),...headers(),...row(1,400),...row(2,811,[4])],
  [item('Nextpage SO',410,33),...row(3,76),item('Total bags 3',120,120)]
 ]);
 const result=await p.read({details:true});
 assert.deepEqual(result.metadata,[
  {page:1,row:1,mailListId:'296761892'},
  {page:1,row:2,mailListId:'296761892'},
  {page:2,row:3,mailListId:'296761892'}
 ]);
 assert.equal(result.rows[1][4],'Nextpage SO');
 assert.deepEqual(result.printedTotals,[3]);
});

test('sorter leaves absent Mail List IDs blank',async()=>{
 const result=await parser([[...headers(),...row(1,400)]]).read({details:true});
 assert.equal(result.metadata[0].mailListId,'');
});

test('sorter rejects mixed Mail List IDs instead of assigning one to all bags',async()=>{
 for(const pages of [
  [[item('Mail List ID : 111',200,40),item('Mail List ID : 222',200,60),...headers(),...row(1,400)]],
  [[item('Mail List ID : 111',200,40),...headers(),...row(1,400)],[item('Mail List ID : 222',200,40),...headers(),...row(2,400)]]
 ])await assert.rejects(parser(pages).read({details:true}),/separate PDF/);
});
