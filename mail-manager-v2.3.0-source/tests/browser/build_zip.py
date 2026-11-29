import hashlib, json, sys, zipfile
from pathlib import Path
src=Path(sys.argv[1]);out=Path(sys.argv[2]);name=sys.argv[3] if len(sys.argv)>3 else 'Mail_Manager_Desktop_v2_2_0'
files=sorted(p for p in src.rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.name!='SHA256SUMS.json')
sums={p.relative_to(src).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
(src/'SHA256SUMS.json').write_text(json.dumps(sums,indent=2,sort_keys=True)+'\n')
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for p in files+[src/'SHA256SUMS.json']:z.write(p,name+'/'+p.relative_to(src).as_posix())
print(len(files)+1,'files',out.stat().st_size//1024,'KB')
