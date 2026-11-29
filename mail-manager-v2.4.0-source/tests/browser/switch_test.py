import json,urllib.error,subprocess,sys,tempfile,time,urllib.request
from pathlib import Path
old,new=sys.argv[1:3]
with tempfile.TemporaryDirectory() as td:
    p1=subprocess.Popen([sys.executable,old+'/server.py','--no-browser','--data-dir',td],stdout=subprocess.PIPE,text=True);u1=p1.stdout.readline().strip()
    ping=lambda u:json.load(urllib.request.urlopen(u+'ping',timeout=3))
    print('running',ping(u1)['version'])
    p2=subprocess.Popen([sys.executable,new+'/server.py','--no-browser','--replace-running','--data-dir',td],stdout=subprocess.PIPE,text=True);u2=p2.stdout.readline().strip()
    print('old exited:',p1.wait(timeout=20)==0,'| new',ping(u2)['version'],'| recovery copies',[f.name for f in (Path(td)/'recovery').glob('*.sqlite')])
    try:urllib.request.urlopen(urllib.request.Request(u2+'api',data=b'{"action":"exit"}',headers={'Content-Type':'application/json'}));print('UNEXPECTED: exit without login accepted')
    except urllib.error.HTTPError as e:print('exit without login refused:',e.code)
    key=json.loads((Path(td)/'running.json').read_text()).get('launcherKey')
    r=urllib.request.urlopen(urllib.request.Request(u2+'api',data=b'{"action":"exit"}',headers={'Content-Type':'application/json','X-Launcher-Key':key}))
    print('exit with launcher key:',json.load(r),'| exited:',p2.wait(timeout=10)==0)
