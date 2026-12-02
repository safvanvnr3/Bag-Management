/* MMS sorter domain logic. The active set's routes, offices and aliases are the only master. */
'use strict';
window.MMSSorter=(()=>{
 // Zero-width / soft-hyphen characters from copied or exported data are removed; other whitespace is collapsed.
 const clean=v=>String(v??'').replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g,'').replace(/[\x00-\x1f\x7f]/g,' ').trim().replace(/\s+/g,' '),key=v=>clean(v).toUpperCase().replace(/[^A-Z0-9]/g,''),bag=v=>clean(v).toUpperCase();
 const columns={bag:['BAGNUMBER','BAGNO','BAGNUMBERS','BAGID','BAGBARCODE'],from:['CLOSEDFROMOFFICE','CLOSEDBY','CLOSEDBYOFFICE','CLOSEDFROM','FROMOFFICE','FROMOFFICENAME','CLOSEDFROMOFFICENAME','CLOSEDBYOFFICENAME'],to:['CLOSEDTOOFFICE','CLOSEDTO','TOOFFICE','TOOFFICENAME','CLOSEDTOOFFICENAME','DESTINATIONOFFICE'],mailListId:['MAILLISTID','MAILLISTNO','MAILLISTNUMBER','MLID','MLNO'],type:['BAGTYPE','BAGTYPENAME']};
 // Numeric Mail List IDs read from Excel may arrive as 296761892.0 or 2.96761892E8.
 const listId=v=>{const t=clean(v);if(/^\d+\.0+$/.test(t))return t.replace(/\.0+$/,'');if(/^\d+(\.\d+)?E\+?\d+$/i.test(t)){const n=Number(t);if(Number.isSafeInteger(n))return String(n);}return t;};
 // Report footers such as "Total Bags : 267" carry no offices and no bag number.
 const summaryRow=r=>!clean(r.from)&&!clean(r.to)&&(!/\d/.test(r.bag)||/\b(TOTAL|GRAND|COUNT|SUM)\b/i.test(r.bag));
 function parseExcel(rows){
  let header=-1,map={};
  for(let i=0;i<Math.min(rows.length,40);i++){
   const keys=(rows[i]||[]).map(key),m={};for(const [field,names] of Object.entries(columns))m[field]=keys.findIndex(v=>names.includes(v));
   if(m.bag>=0&&m.from>=0&&m.to>=0){header=i;map=m;break;}
  }
  if(header<0)throw Error('Required columns: Bag Number, Closed From Office / Closed By, Closed To Office / Closed To.');
  const out=[];
  for(let i=header+1;i<rows.length;i++){
   const row=rows[i]||[];if(!Object.values(map).some(c=>c>=0&&clean(row[c])))continue;
   const rec={row:i+1,page:0};for(const [field,c] of Object.entries(map))rec[field]=c<0?'':clean(row[c]);rec.bag=bag(rec.bag);rec.mailListId=listId(rec.mailListId);if(summaryRow(rec))continue;out.push(rec);
  }
  if(!out.length)throw Error('No bag rows were found.');return out;
 }
 function issue(r){return !/^[A-Z]{3}[0-9]{10}$/.test(bag(r.bag))?'Bag number must be 3 letters followed by 10 digits.':!clean(r.from)?'Closed By / From office is missing.':!clean(r.to)?'Closed To office is missing.':'';}
 function officeFor(value,master){
  const k=key(value),matches=master.offices.filter(o=>key(o.name)===k);
  if(matches.length===1)return matches[0];if(matches.length>1)return null;
  const alias=master.aliases?.[k];return alias?master.offices.find(o=>o.id===alias)||null:null;
 }
 function view(batch,master){
  const invalid=[],excluded=[],byBag=new Map();
  for(const r of batch.rows){if(r.excluded){excluded.push(r);continue;}const problem=issue(r);if(problem){invalid.push({...r,issue:problem});continue;}const k=bag(r.bag);if(!byBag.has(k))byBag.set(k,[]);byBag.get(k).push(r);}
  const accepted=[],conflicts=[],variants=[];let duplicates=0;
  for(const [number,source] of byBag){
   // Only a different Closed By / Closed To is a real conflict: it changes the MMS or the Mail List row.
   // A repeated bag whose Mail List ID or Bag Type differs (or is blank in one file) counts once.
   const signatures=new Set(source.map(r=>JSON.stringify([key(r.from),key(r.to)])));
   const choice=batch.choices[number];
   if(choice==='exclude'){excluded.push(...source);continue;}
   let selected=source.find(r=>r.id===choice);
   if(signatures.size>1&&!selected){conflicts.push({bag:number,rows:source});continue;}
   selected={...(selected||source[0])};duplicates+=source.length-1;
   for(const f of ['mailListId','type'])if(!clean(selected[f]))selected[f]=source.map(r=>clean(r[f])).find(Boolean)||'';
   const ids=[...new Set(source.map(r=>clean(r.mailListId)).filter(Boolean))],types=[...new Set(source.map(r=>key(r.type)).filter(Boolean))];
   if(source.length>1&&(ids.length>1||types.length>1))variants.push({bag:number,rows:source,mailListIds:ids});
   const office=officeFor(selected.to,master),route=office&&master.routes.find(m=>m.id===office.routeId);
   accepted.push({...selected,bag:number,officeId:route?office.id:'',officeName:route?office.name:selected.to,routeId:route?.id||'',routeName:route?.name||'Unmatched',sources:source});
  }
  const routeRank=new Map(master.routes.map((r,i)=>[r.id,i])),officeRank=new Map(master.offices.map((r,i)=>[r.id,i]));
  accepted.sort((a,b)=>(routeRank.get(a.routeId)??1e9)-(routeRank.get(b.routeId)??1e9)||(officeRank.get(a.officeId)??1e9)-(officeRank.get(b.officeId)??1e9));
  const groups=master.routes.map(m=>({...m,rows:accepted.filter(r=>r.routeId===m.id)})),unmatched=accepted.filter(r=>!r.routeId);
  const counts=new Map();for(const r of accepted)counts.set(r.officeId||r.to,(counts.get(r.officeId||r.to)||0)+1);
  return {accepted,groups,unmatched,invalid,conflicts,variants,duplicates,excluded,counts,review:invalid.length+conflicts.length};
 }
 function copyText(rows){return rows.map(r=>r.bag).join('\r\n');}
 // v2.3.1: CSV has two columns, Office and Bag Number.
 const cell=v=>{let x=String(v??'');if(/^[=+@-]/.test(x))x="'"+x;return /[",\r\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x;};
 function csv(rows){return '\ufeffOffice,Bag Number\r\n'+rows.map(r=>cell(r.officeName||r.to||'')+','+cell(r.bag)).join('\r\n')+(rows.length?'\r\n':'');}
 // v2.3.1 "For Despatching in APT": these offices are sorted into the named MMS, whatever the master says.
 const APT={VENGARA:['TIRURANGADISO','TANURMBRSO','PARPANANGADISO'],VELIMUKKU:['ABDURAHIMANNAGARSO']};
 const APT_OFFICES=Object.values(APT).flat();
 const findRoute=(master,name)=>{const k=key(name);return master.routes.find(x=>key(x.name)===k)||master.routes.find(x=>key(x.name).startsWith(k))||null;};
 // v2.5.1: put offices (by name key) into the given MMS (by name); offices not listed keep the master MMS.
 function routeOverride(master,officeToRoute){
  const m={...master,offices:master.offices.map(o=>({...o}))},moved=[],found=[];
  for(const o of m.offices){
   const k=key(o.name);if(!(k in officeToRoute))continue;
   const r=officeToRoute[k]?findRoute(master,officeToRoute[k]):null;
   const cur=master.routes.find(x=>x.id===o.routeId);
   if(!r){found.push(o.name+' → '+(cur?cur.name:'?'));continue;}
   found.push(o.name+' → '+r.name);if(o.routeId!==r.id){o.routeId=r.id;moved.push(o.name);}
  }
  m.apt={found,moved};return m;
 }
 // ON: Tirurangadi / TanurMBR / Parpanangadi -> VENGARA, Abdurahiman Nagar -> VELIMUKKU.
 function aptMaster(master){const map={};for(const [r,names] of Object.entries(APT))for(const n of names)map[n]=r;return routeOverride(master,map);}
 return {clean,key,bag,listId,parseExcel,issue,officeFor,view,copyText,csv,aptMaster,routeOverride,APT,APT_OFFICES};
})();
