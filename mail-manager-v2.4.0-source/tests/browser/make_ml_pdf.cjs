// Fictional text-based Regular Mail List PDF (SrNo, Bag Number, Bag Type, Closed By, Closed To) with a Mail List ID.
const PDFLib=require(process.argv[2]+'/web/vendor/pdf-lib.min.js'),fs=require('fs');
(async()=>{const {PDFDocument,StandardFonts}=PDFLib;const doc=await PDFDocument.create(),f=await doc.embedFont(StandardFonts.Helvetica),p=doc.addPage([595.28,842]);
const t=(s,x,y,size=10)=>p.drawText(s,{x,y:842-y,size,font:f});
t('Department of Posts',220,40,14);t('Regular Mail List',230,60,12);t('Mail List ID : 296770001',42,90);
['SrNo','Bag Number','Bag Type','Closed By','Closed To'].forEach((h,i)=>t(h,[45,110,215,295,400][i],180));
const rows=[['VGR6234500021','PL','Kozhikode PH','Tanalur SO'],['VGR6234500022','PL','Kozhikode PH','Tirurangadi SO'],['VGR6234500023','L','Ernakulam NSH','Parpanangadi SO']];
rows.forEach((r,i)=>{t(String(i+1),52,210+i*24);r.forEach((v,j)=>t(v,[110,215,295,400][j],210+i*24));});
t('Total bags : 3',42,300);fs.writeFileSync(process.argv[3],await doc.save());})();
