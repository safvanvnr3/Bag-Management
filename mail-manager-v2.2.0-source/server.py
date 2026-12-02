"""Starts the offline app. Bound exclusively to localhost; random per-run URL."""
import argparse, base64, json, mimetypes, os, secrets, shutil, sqlite3, subprocess, sys, threading, traceback, urllib.request, webbrowser, tempfile, zipfile
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from core import Store, VERSION, duty_date
import sorter_store
from launcher import running_instance, version_tuple, confirm_switch, request_shutdown, acquire_instance_lock, recovery_before_update
ROOT=Path(__file__).resolve().parent

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--data-dir');parser.add_argument('--no-browser',action='store_true');parser.add_argument('--replace-running',action='store_true',help='After saving current work, gracefully switch an older running app to this version.');args=parser.parse_args()
    folder=Path(args.data_dir) if args.data_dir else Path(os.environ.get('LOCALAPPDATA',str(Path.home()/'.local/share')))/'TirurMailManager2'
    folder.mkdir(parents=True,exist_ok=True);running=folder/'running.json'
    def open_window(url):
        if args.no_browser:return
        for base in ('PROGRAMFILES(X86)','PROGRAMFILES','LOCALAPPDATA'):
            for rel in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'):
                p=Path(os.environ.get(base,''))/rel
                if p.is_file():subprocess.Popen([str(p),'--app='+url],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);return
        webbrowser.open(url)
    active=running_instance(running);upgrading=None
    if active:
        if version_tuple(active['version'])>=version_tuple(VERSION):
            open_window(active['url']);print(active['url'],flush=True);return
        if args.no_browser and not args.replace_running:
            raise RuntimeError(f"Version {active['version']} is still running. Exit it first, or use --replace-running after saving current work.")
        if not args.replace_running and not confirm_switch(active['version'],VERSION):
            open_window(active['url']);print(active['url'],flush=True);return
        request_shutdown(active);upgrading=active['version']
    lock=acquire_instance_lock(folder/'instance.lock',timeout=15 if upgrading else 0)
    if upgrading:recovery_before_update(folder,upgrading,VERSION)
    store=Store(folder);token=secrets.token_urlsafe(30);prefix='/'+token+'/'
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def send(self,data,status=200,ctype='application/json',extra=None):
            if ctype=='application/json':data=json.dumps(data).encode()
            self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'self' blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")
            for k,v in (extra or {}).items():self.send_header(k,v)
            self.end_headers();self.wfile.write(data)
        def valid(self):
            return self.headers.get('Host')==host and self.path.startswith(prefix) and self.headers.get('Origin',origin)==origin
        def do_GET(self):
            if not self.valid():return self.send({'error':'Access denied.'},403)
            name=self.path[len(prefix):].split('?',1)[0]
            if name=='ping':return self.send({'app':'Tirur Mail Manager','version':VERSION})
            if name=='backup.zip':
                with tempfile.TemporaryDirectory(dir=folder) as td:
                    snapshot=Path(td)/'mail-manager.sqlite';target=sqlite3.connect(snapshot)
                    try:store.db.backup(target)
                    finally:target.close()
                    archive=Path(td)/'backup.zip'
                    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
                        z.write(snapshot,'mail-manager.sqlite');z.writestr('manifest.json',json.dumps({'app':'Tirur Mail Manager','version':2}))
                    self.send_response(200);self.send_header('Content-Type','application/zip');self.send_header('Content-Length',str(archive.stat().st_size));self.send_header('Content-Disposition','attachment; filename="Mail_Manager_Backup.zip"');self.send_header('Cache-Control','no-store');self.end_headers()
                    with archive.open('rb') as f:shutil.copyfileobj(f,self.wfile,1024*1024)
                return
            if name.startswith('pdf/'):
                row=store.db.execute('SELECT data FROM prints WHERE id=?',(name[4:],)).fetchone()
                if not row:return self.send({'error':'PDF not found'},404)
                return self.send(row[0],ctype='application/pdf')
            if name.startswith('recovery-download/'):
                f=name.split('/',1)[1]
                if f not in [r['name'] for r in store.recovery_list()]:return self.send({'error':'Not found'},404)
                return self.send((folder/'recovery'/f).read_bytes(),ctype='application/octet-stream',extra={'Content-Disposition':'attachment; filename="'+f+'"'})
            path=(ROOT/'web'/(name or 'index.html')).resolve()
            if not path.is_relative_to(ROOT/'web') or not path.is_file():return self.send({'error':'Not found'},404)
            ctype={'.js':'application/javascript','.css':'text/css','.html':'text/html'}.get(path.suffix,mimetypes.guess_type(path.name)[0] or 'application/octet-stream')
            data=path.read_bytes()
            if path==ROOT/'web'/'index.html':
                data=data.replace(b'{{APP_VERSION}}',VERSION.encode('ascii'))
                data=data.replace(b'<html lang="en">',('<html lang="en" data-theme-storage="computer" data-theme="'+store.theme()+'">').encode())
            self.send(data,ctype=ctype)
        def do_POST(self):
            if not self.valid() or self.path not in (prefix+'api',prefix+'restore-file'):return self.send({'error':'Access denied.'},403)
            try:
                if self.path==prefix+'restore-file':
                    size=int(self.headers.get('Content-Length',0))
                    if not 0<size<=2*1024*1024*1024:raise ValueError('Backup ZIP must be below 2 GB.')
                    with tempfile.TemporaryDirectory(dir=folder) as td:
                        archive=Path(td)/'import.zip'
                        with archive.open('wb') as f:
                            remaining=size
                            while remaining:
                                data=self.rfile.read(min(1024*1024,remaining))
                                if not data:raise ValueError('Backup upload was interrupted.')
                                f.write(data);remaining-=len(data)
                        with zipfile.ZipFile(archive) as z:
                            if len(z.namelist())!=2 or set(z.namelist())!={'manifest.json','mail-manager.sqlite'}:raise ValueError('Choose a Mail Manager v2 backup ZIP, not the application ZIP.')
                            if z.getinfo('manifest.json').file_size>4096 or z.getinfo('mail-manager.sqlite').file_size>4*1024*1024*1024:raise ValueError('Backup contents exceed the supported size.')
                            manifest=json.loads(z.read('manifest.json'))
                            if manifest.get('app')!='Tirur Mail Manager' or manifest.get('version')!=2:raise ValueError('Unsupported backup format.')
                            target=Path(td)/'mail-manager.sqlite'
                            with z.open('mail-manager.sqlite') as src,target.open('wb') as out:shutil.copyfileobj(src,out,1024*1024)
                        result=store.restore_sqlite(target)
                    return self.send(result)
                if self.headers.get('Content-Type','').split(';')[0]!='application/json':raise ValueError('JSON required.')
                size=int(self.headers.get('Content-Length',0))
                if size<=0 or size>256*1024*1024:raise ValueError('Request exceeds 256 MB.')
                p=json.loads(self.rfile.read(size));act=p['action']
                if act=='state':result={'state':store.get(p.get('id')),'version':VERSION,'today':duty_date()}
                elif act=='sorter':result=sorter_store.action(store.db,p)
                elif act=='from-offices':result=store.from_offices()
                elif act=='remember-from':result=store.remember_from_office(p['name'])
                elif act=='list':result=store.list_sets()
                elif act=='activate':result=store.activate(p['id'])
                elif act=='new':result=store.new_set(p)
                elif act=='mutate':result=store.mutate(p)
                elif act=='undo':result=store.undo(p)
                elif act=='untrash':result=store.untrash(p['id'])
                elif act=='search':result=store.search(p['q'])
                elif act=='backup':result=store.backup()
                elif act=='restore':result=store.restore(p['data'])
                elif act=='verify-backup':result=store.verify_backup(p['data'])
                elif act=='queue':result=store.queue_action(p)
                elif act=='health':result=store.health()
                elif act=='theme':result={'theme':store.theme(p.get('value'))}
                elif act=='backup-mark':result=store.backup_mark()
                elif act=='print-data':
                    s=store.get(p['id']);result={'state':s,'fingerprint':store.fingerprint(s,p['scope'])}
                elif act=='save-print':result=store.save_print(p)
                elif act=='prints':result=store.prints(p['id'],p.get('addTime',False),p.get('pdfFormat','existing'))
                elif act=='printed':
                    with store.db:store.db.execute('UPDATE prints SET printed=? WHERE id=?',(int(bool(p['printed'])),p['pdf']))
                    result=True
                elif act=='recovery-list':result=store.recovery_list()
                elif act=='recover':result=store.recover(p['name'])
                elif act=='exit':
                    result=True;threading.Thread(target=self.server.shutdown,daemon=True).start()
                else:raise ValueError('Unknown action.')
                self.send(result)
            except (ValueError,KeyError,TypeError,sqlite3.IntegrityError,zipfile.BadZipFile) as e:self.send({'error':str(e)},400)
            except Exception:
                with open(folder/'errors.log','a') as f:traceback.print_exc(file=f)
                self.send({'error':'Could not complete this action. Your transaction was not partially saved. Check the recovery options or errors.log.'},500)
    http=HTTPServer(('127.0.0.1',0),Handler);host='127.0.0.1:'+str(http.server_port);origin='http://'+host;url=origin+prefix
    running.write_text(json.dumps({'url':url,'pid':os.getpid()}));print(url,flush=True);open_window(url)
    try:http.serve_forever()
    finally:
        store.db.close();http.server_close();running.unlink(missing_ok=True);lock.close()
if __name__=='__main__':
    try:main()
    except Exception as e:
        traceback.print_exc()
        if os.name=='nt':
            import ctypes;ctypes.windll.user32.MessageBoxW(None,str(e),'Mail Manager could not start',16)
        sys.exit(1)
