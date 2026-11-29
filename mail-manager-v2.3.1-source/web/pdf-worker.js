self.window=self;
importScripts('vendor/pdf-lib.min.js','pdf-style.js','fonts.js','bag-rules.js','pdf.js','next-set.js','next-set-pdf.js');
self.onmessage=async e=>{try{const {state,scope}=e.data;const data=scope.startsWith('mms:')?await MailPDF.build(state,scope.slice(4)):await NextSetPDF.build(state,scope);self.postMessage({data},[data.buffer]);}catch(err){self.postMessage({error:err.message});}};
