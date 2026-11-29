/* Shared import and covering rules, used by the UI, storage and PDF worker. */
window.BagRules = (() => {
 const clean = value => String(value ?? '').trim();
 const scanNumber = value => { const number=clean(value).replace(/[a-z]/g,c=>c.toUpperCase()); if(!/^[A-Z]{3}[0-9]{10}$/.test(number))throw Error('Bag number must contain 3 English letters followed by 10 digits, e.g. ABC1234567890.'); return number; };
 const norm = value => clean(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
 // Quantity-only imports retain a one-way receipt, not a printable bag number.
 const key = value => window.sha256Hex(new TextEncoder().encode(clean(value).toUpperCase()));
 const keys = bag => bag.number ? [key(bag.number)] : (bag.importKeys || []);
 const sameDestination = (a, b) => ['scope','office','type','closed'].every(k => a[k] === b[k]);
 function seenBags(bags) {
  const seen = new Map();
  for (const bag of bags) for (const k of keys(bag)) seen.set(k, bag);
  return seen;
 }
 function importStatus(state, rows) {
  const seen = seenBags(state.bags), offices = new Set(state.offices.map(o => o.id)), types = new Set(state.types.map(t => t.id));
  return rows.map(row => {
   const r = {...row, number:clean(row.number), closed:clean(row.closed)};
   let error = '';
   if (!r.number || r.number.length > 70 || /[^\x21-\x7e]/.test(r.number)) error = 'Invalid bag number';
   else if (!offices.has(r.office)) error = 'Choose destination office';
   else if (!types.has(r.type)) error = 'Choose bag type';
   else if (r.scope !== 'mms' && !Object.hasOwn(state.destinations, r.scope)) error = 'Choose handover destination';
   else if (!r.closed || r.closed.length > 70 || /[^\x20-\x7e]/.test(r.closed)) error = 'Enter From office';
   let status = 'New';
   const k = error ? '' : key(r.number), old = seen.get(k);
   if (!error && old) {
    if (sameDestination(old, r)) status = 'Already counted';
    else error = 'Bag number conflicts with another office / type / From office';
   }
   if (!error) seen.set(k, r);
   return {...r, error, status:error ? 'Needs correction' : status};
  });
 }
 function quantities(rows) {
  const groups = new Map();
  for (const r of rows) {
   const groupKey = JSON.stringify([r.scope, r.office, r.type, r.closed]);
   if (!groups.has(groupKey)) groups.set(groupKey, {scope:r.scope,office:r.office,type:r.type,closed:r.closed,number:'',qty:0,importKeys:[]});
   const group = groups.get(groupKey);
   group.qty += r.qty;
   group.importKeys.push(key(r.number));
  }
  return [...groups.values()];
 }
 const isBloodType = t => [t.code, t.label].some(v => /^(BLD|BLOOD|BLOODSAMPLES?|BLOODSAMPLEBAGS?|BLOODBAGS?)$/.test(norm(v)));
 function coveringDestination(state, office) {
  const count = state.types.filter(isBloodType).reduce((n, t) => n + (state.entries[office.id]?.[t.id] || 0), 0);
  return office.name + (count ? ' (BLOOD - ' + count + ')' : '');
 }
 return {scanNumber,key,keys,seenBags,sameDestination,importStatus,quantities,isBloodType,coveringDestination};
})();
