const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../web/app.js'), 'utf8');

function app() {
  const button = {};
  const c = {
    S: {
      date: '2026-11-14', destinations: {ICH: 'ICH'},
      routes: [{id: 'r1', name: 'Route one'}, {id: 'r2', name: 'Route two'}],
      offices: [{id: 'o1', name: 'Office one', routeId: 'r1'}, {id: 'o2', name: 'Office two', routeId: 'r2'}],
      types: [{id: 'pl', code: 'PL', label: 'PL'}, {id: 'sp', code: 'SPD', label: 'SP'}],
      bags: Array.from({length: 112}, (_, i) => ({id: String(i), scope: 'mms', office: 'o1', type: 'pl', closed: 'Origin', number: 'CBX' + String(i).padStart(10, '0'), qty: 1}))
    },
    scope: 'mms', recordMode: true, recordPage: 1, selected: new Set(['0']),
    filter: '', route: '', bagTypeFilter: '',
    sum: rows => rows.reduce((n, row) => n + row.qty, 0),
    $: () => button,
    download: (data, name, type) => { c.output = {data, name, type}; }
  };
  vm.createContext(c);
  for (const name of ['customOffices', 'allOffices', 'scopeOffices', 'officeName', 'typeName', 'routeName', 'activeBags', 'matchingRows', 'exportCSV', 'exportOfficeTotals']) {
    vm.runInContext(source.split('\n').find(line => line.startsWith('function ' + name + '(')), c);
  }
  // Exercise the actual Export CSV button binding, including its view dispatch.
  const start = source.indexOf("$('#exportOfficeTotals').onclick=");
  vm.runInContext(source.slice(start, source.indexOf(';', start) + 1), c);
  c.click = () => button.onclick();
  return c;
}

test('Records CSV exports all 112 records across pages regardless of row selection', () => {
  const c = app(), before = JSON.stringify(c.S);
  c.click();
  assert.equal(c.output.name, 'Bag_Records_2026-11-14.csv');
  assert.equal(c.output.data.split('\r\n').length, 113);
  assert.match(c.output.data, /"From Office","Bag Number","Quantity"/);
  assert.match(c.output.data, /CBX0000000111/);
  assert.equal(JSON.stringify(c.S), before);
});

test('export switches back to office totals and then back to individual records', () => {
  const c = app();
  c.recordMode = false;
  c.click();
  assert.equal(c.output.name, 'Office_Totals_2026-11-14.csv');
  assert.equal(c.output.data, '\ufeff"Office","PL","Total"\r\n"Office one","112","112"\r\n"TOTAL","112","112"');
  c.recordMode = true;
  c.click();
  assert.equal(c.output.data.split('\r\n').length, 113);
});

test('records export respects scope, search, MMS route and bag type together', () => {
  const c = app();
  const row = {scope: 'mms', office: 'o2', type: 'sp', closed: 'Special origin', number: '', qty: 7};
  c.S.bags.push(row, {...row, scope: 'ICH'}, {...row, office: 'o1'}, {...row, type: 'pl'}, {...row, closed: 'Other'});
  c.filter = 'Special'; c.route = 'r2'; c.bagTypeFilter = 'sp';
  c.click();
  assert.equal(c.output.data.split('\r\n').length, 2);
  assert.ok(c.output.data.endsWith('"MMS bags","Route two","Office two","SP","Special origin","","7"'));
});

test('CSV preserves Unicode, commas, quotes, newlines, quantities and formula protection', () => {
  const c = app();
  c.S.bags = [{scope: 'mms', office: 'o1', type: 'pl', closed: '=Origin,"കേരളം"\nLine two', number: '', qty: 17}];
  c.click();
  assert.equal(c.output.type, 'text/csv;charset=utf-8');
  assert.ok(c.output.data.startsWith('\ufeff'));
  assert.ok(c.output.data.endsWith('"\'=Origin,""കേരളം""\nLine two","","17"'));
});

test('no filter matches exports only the record header', () => {
  const c = app(); c.filter = 'no matching office'; c.click();
  assert.equal(c.output.data, '\ufeff"Scope","MMS","Office","Bag Type","From Office","Bag Number","Quantity"');
});

test('Records button toggles both ways, clearing selection and pagination without changing bags', () => {
  const c = app(), before = JSON.stringify(c.S);
  let renders = 0;
  c.renderRows = () => renders++;
  c.recordMode = false;
  const start = source.indexOf("$('#recordView').onclick=");
  const end = source.indexOf(";$('#exportOfficeTotals')", start);
  vm.runInContext(source.slice(start, end + 1), c);
  c.click();
  assert.equal(c.recordMode, true);
  assert.equal(c.recordPage, 0);
  assert.equal(c.selected.size, 0);
  c.recordPage = 1; c.selected.add('1');
  c.click();
  assert.equal(c.recordMode, false);
  assert.equal(c.recordPage, 0);
  assert.equal(c.selected.size, 0);
  assert.equal(renders, 2);
  assert.equal(JSON.stringify(c.S), before);
});
