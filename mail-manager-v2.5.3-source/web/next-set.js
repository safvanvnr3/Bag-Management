/* Separate outgoing handover records for the next working set. */
window.NextSet = (() => {
 const destinations = Object.freeze({'2A':'MA Tirur RMS/2A','2B':'MA Tirur RMS/2B','ICH':'ICH Tirur'});
 const list = s => ({...destinations,...(s.mailDestinations||{})});
 const clone = x => JSON.parse(JSON.stringify(x));
 const empty = () => ({entries:{},bagNumbers:{},mailLists:[]});
 function get(s,key){if(!Object.hasOwn(list(s),key))throw Error('Choose MA Tirur RMS/2A or MA Tirur RMS/2B.');return s.nextSet?.[key] || empty();}
 function ensure(s,key){get(s,key);s.nextSet ||= {};return s.nextSet[key] ||= empty();}
 function asSession(s,key){const d=get(s,key);return {id:s.id+'-next-'+key,date:s.date,set:s.set,dispatch:s.dispatch,routes:s.routes,offices:s.offices,types:s.types,entries:clone(d.entries),bagNumbers:clone(d.bagNumbers)};}
 function saveBags(s,key,target){const d=ensure(s,key);d.entries=target.entries;d.bagNumbers=target.bagNumbers;}
 function totals(s,key){const d=get(s,key),loose=Object.values(d.entries).reduce((n,c)=>n+Object.values(c).reduce((a,b)=>a+b,0),0),mls=d.mailLists.reduce((n,r)=>n+r.mls,0),covered=d.mailLists.reduce((n,r)=>n+r.bags,0);return {loose,mls,covered,bags:loose+covered};}
 function count(n,label,min=0){if(typeof n!=='number'||!Number.isSafeInteger(n)||n<min||n>1000000)throw Error(label+' must be a whole number from '+min+' to 1,000,000.');}
 function name(v,label){if(typeof v!=='string'||!v.trim()||v.length>70||/[^\x20-\x7e]/.test(v))throw Error(label+' must use 1-70 English letters, numbers or standard punctuation.');}
 function object(x){return x&&typeof x==='object'&&!Array.isArray(x);}
 function validate(s,officeIds,typeIds){
  if(s.mailDestinations!==undefined){if(!object(s.mailDestinations)||Object.keys(s.mailDestinations).length>2000)throw Error('Invalid destinations.');const names=new Set();for(const [k,v] of Object.entries(list(s))){if(!/^[a-zA-Z0-9-]+$/.test(k)||['__proto__','constructor','prototype'].includes(k))throw Error('Invalid destination ID.');name(v,'Destination');const n=v.trim().toUpperCase();if(names.has(n))throw Error('Duplicate destination name.');names.add(n);}}
  if(s.nextSet===undefined)return;
  if(!object(s.nextSet)||Object.keys(s.nextSet).some(k=>!Object.hasOwn(list(s),k)))throw Error('Invalid next-set destination.');
  const saved=new Set(Object.values(s.bagNumbers||{}).flatMap(c=>Object.values(c).flat()).map(x=>x.toUpperCase()));
  for(const key of Object.keys(s.nextSet)){
   const d=s.nextSet[key];
   if(!object(d)||!object(d.entries)||!object(d.bagNumbers)||!Array.isArray(d.mailLists)||d.mailLists.length>2000)throw Error('Invalid next-set records.');
   for(const [oid,counts] of Object.entries(d.entries)){
    if(!officeIds.has(oid)||!object(counts))throw Error('Invalid next-set office.');
    for(const [tid,n] of Object.entries(counts)){if(!typeIds.has(tid))throw Error('Invalid next-set bag type.');count(n,'Next-set bag quantity');}
   }
   BagNumbers.validate({...s,entries:d.entries,bagNumbers:d.bagNumbers},officeIds,typeIds);
   for(const n of Object.values(d.bagNumbers).flatMap(c=>Object.values(c).flat())){
    if(saved.has(n.toUpperCase()))throw Error('Bag '+n+' is already recorded in Bag entry or another next-set destination. Record each numbered bag in one place.');
    saved.add(n.toUpperCase());
   }
   const ids=new Set();
   for(const row of d.mailLists){
    if(!object(row)||typeof row.id!=='string'||!/^[a-zA-Z0-9-]+$/.test(row.id)||ids.has(row.id))throw Error('Invalid or duplicate next-set ML entry.');
    ids.add(row.id);name(row.from,'ML From office');name(row.to,'ML To office');count(row.mls,'Number of MLs',1);count(row.bags,'Bags covered by the MLs');
   }
  }
 }
 function checkImport(s,plan,key=null){
  const scopes=[{key:null,label:'Bag entry',data:s},...Object.keys(list(s)).map(k=>({key:k,label:list(s)[k],data:get(s,k)}))];
  const used=new Map();
  for(const scope of scopes)if(scope.key!==key)for(const n of Object.values(scope.data.bagNumbers||{}).flatMap(c=>Object.values(c).flat()))used.set(n.toUpperCase(),scope.label);
  for(const n of Object.values(plan.groups).flat())if(used.has(n.toUpperCase()))plan.errors.push('Bag '+n+' is already saved under '+used.get(n.toUpperCase())+'. Record it in one place only.');
  return plan;
 }
 function uses(s,kind,id){return Object.keys(list(s)).some(k=>{const d=get(s,k);return kind==='office'?Object.values(d.entries[id]||{}).some(n=>n>0):Object.values(d.entries).some(c=>c[id]>0);});}
 return {destinations,list,get,ensure,asSession,saveBags,totals,validate,checkImport,uses};
})();
