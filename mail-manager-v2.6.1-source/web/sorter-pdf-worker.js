self.window=self;
importScripts('vendor/pdf-lib.min.js','pdf-style.js','sorter-core.js','sorter-pdf.js');
self.onmessage=async e=>{try{const {kind,batch,master,header}=e.data,data=await SorterPDF.build(kind,batch,master,header);self.postMessage({data},[data.buffer]);}catch(err){self.postMessage({error:err.message});}};
