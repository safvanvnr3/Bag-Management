/* SHA-256 fallback for local HTTP previews. HTTPS uses native Web Crypto. */
window.sha256Hex=bytes=>{
 const primes=[];for(let n=2;primes.length<64;n++){let prime=true;for(let d=2;d*d<=n;d++)if(n%d===0){prime=false;break;}if(prime)primes.push(n);}
 const fract=n=>(n-Math.floor(n))*4294967296>>>0,K=primes.map(n=>fract(Math.cbrt(n))),H=primes.slice(0,8).map(n=>fract(Math.sqrt(n))),length=Math.ceil((bytes.length+9)/64)*64,buffer=new Uint8Array(length),view=new DataView(buffer.buffer),w=new Uint32Array(64),ror=(x,n)=>x>>>n|x<<32-n;
 buffer.set(bytes);buffer[bytes.length]=128;view.setUint32(length-8,Math.floor(bytes.length*8/4294967296));view.setUint32(length-4,(bytes.length*8)>>>0);
 for(let offset=0;offset<length;offset+=64){for(let i=0;i<16;i++)w[i]=view.getUint32(offset+i*4);for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(ror(x,7)^ror(x,18)^x>>>3)+w[i-7]+(ror(y,17)^ror(y,19)^y>>>10))>>>0;}let [a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const t1=(h+(ror(e,6)^ror(e,11)^ror(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0,t2=((ror(a,2)^ror(a,13)^ror(a,22))+((a&b)^(a&c)^(b&c)))>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}[a,b,c,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)>>>0);}
 return H.map(x=>x.toString(16).padStart(8,'0')).join('');
};
