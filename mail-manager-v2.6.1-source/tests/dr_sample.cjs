// The supplied DAILY_REPORT_OF_MAIL_AGENT.pdf (MA TIRUR RMS/2B, 02/12/2026) as DR data, plus two ERs.
const P=(text,o={})=>({t:'p',runs:typeof text==='string'?[{text,b:false,i:false,u:false}]:text,align:o.align||'left',size:o.size||'normal',list:!!o.list});
function sampleState(){
 const r1={id:'r1',heading:'OFFICIAL REPORT DATED 02/12/2026',srm:'',blocks:[P('MMS Wise details of parcel receipts : -'),
  {t:'table',rows:[['Sl.No','MMS/RTN','PH CLT','PO Side'],['1','Ponnani MMS','34','-'],['2','Manimooly MMS','197','-'],['3','CLT EKM RTN','-','234']]},
  P('MMS Wise details of parcel dispatch:-'),
  {t:'table',rows:[['Sl.No','Section/RTN','PH CLT','PO Side'],['1','EMMS 1','35','-'],['2','EMMS 2','198','-']]}]};
 const r2={id:'r2',heading:'KOZHIKKODE RS TMO DATED 02/12/2026',srm:'',er:'e1',blocks:[P('From the above office to Tirur RMS ML received through RTN, Only 15 LPC bags to Othukkungal SO were received against 16 bags entered in the Mail list.')]};
 const rows=[['MMS Name','Actual Time','Vehicle Number','Receipt Time','Bags','Vehicle Number'],['Kuttippuram','17:55','KL55E3455','18:30','98','KL45A5654'],['Ponnani','18:06','KL46AB5645','','',''],['Valanchery','17:45','','','',''],['Vengara','17;55','','','',''],['Velimukku','19:30','','','',''],['Perinthalmanna','19:30','','','',''],['Tirur HO','18:20','','','',''],['EMMS 1','','','','',''],['EMMS 2','','','','','']];
 const r3={id:'r3',heading:'OFFICIAL REPORT DATED 02/12/2026',srm:'',blocks:[P('Today the following MMS received from the below mentioned Vehicles'),{t:'table',rows}]};
 const e1={id:'e1',src:'r2',title:'ER 2 of DR of MA TIRUR RMS/2B Dated 02/12/2026',heading:'KOZHIKKODE RS TMO DATED 02/12/2026',blocks:r2.blocks};
 const e2={id:'e2',src:'r1',title:'ER 1 of DR of MA TIRUR RMS/2B Dated 02/12/2026',heading:'OFFICIAL REPORT DATED 02/12/2026',blocks:[P([{text:'Styled: ',b:true,i:false,u:false},{text:'italic',b:false,i:true,u:false},{text:' and ',b:false,i:false,u:false},{text:'underlined',b:false,i:false,u:true},{text:' text.',b:false,i:false,u:false}]),P('Centred large line',{align:'center',size:'large'}),P('First point\nSecond point',{list:true}),P('Right aligned',{align:'right'}),...r1.blocks]};
 return {id:'s1',date:'2026-12-02',name:'SET 2B',dispatch:'Tirur RMS L2U',extras:{dr:{office:'MA TIRUR RMS/2B',reports:[r1,r2,r3]},er:[e1,e2]}};
}
module.exports={sampleState,P};
