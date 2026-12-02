"""Starts the offline app. Bound exclusively to localhost; random per-run URL.
v2.6.1 --demo: for a test link through GitHub Codespaces port forwarding (still bound to 127.0.0.1, fixed port,
own demo data folder, never the real Windows data). Requests must come from the same site (Origin check)."""
import argparse, base64, json, mimetypes, os, secrets, shutil, sqlite3, subprocess, sys, threading, traceback, urllib.request, webbrowser, tempfile, zipfile
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from core import Store, VERSION, duty_date
import sorter_store
from launcher import running_instance, version_tuple, confirm_switch, request_shutdown, acquire_instance_lock, recovery_before_update
ROOT=Path(__file__).resolve().parent

def demo_main(args):
    folder=Path(args.data_dir) if args.data_dir else ROOT.parent/'mail-manager-demo-data'
    real=Path(os.environ.get('LOCALAPPDATA',str(Path.home()/'.local/share')))/'TirurMailManager2'
    if folder.resolve()==real.resolve():raise RuntimeError('Demo mode never uses the real data folder. Choose another --data-dir.')
    return serve(folder,args,demo=True)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--data-dir');parser.add_argument('--no-browser',action='store_true');parser.add_argument('--replace-running',action='store_true',help='After saving current work, gracefully switch an older running app to this version.');parser.add_argument('--demo',action='store_true',help='Test link mode for GitHub Codespaces (test data only).');parser.add_argument('--port',type=int,default=8080);args=parser.parse_args()
    if args.demo:return demo_main(args)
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
    return serve(folder,args,lock=lock,running=running,open_window=open_window)

def serve(folder,args,demo=False,lock=None,running=None,open_window=None):
    folder.mkdir(parents=True,exist_ok=True)
    store=Store(folder);token=secrets.token_urlsafe(30);prefix='/' if demo else '/'+token+'/';launcher_key=secrets.token_urlsafe(24)
    ADMIN_ONLY={'users','audit','admin-sets','restore','verify-backup','recover','untrash','pending-signups','signup-decision','versions'}
    PUBLIC={'whoami','login','setup-admin','signup'}
    # v2.5.0: this version may have been blocked by the admin (Admin > Allowed versions).
    store.record_version(VERSION)
    blocked=not store.version_allowed(VERSION)
    BLOCKED_PAGE=('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Update required</title><style>body{font:18px/1.7 "Segoe UI","Nirmala UI",Arial,sans-serif;background:#0f4d40;color:#1d2a26;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:16px}main{background:#fff;max-width:560px;padding:32px;border-radius:12px}h1{color:#b3261e;margin-top:0}</style></head><body><main>'
        '<h1>Update required</h1><p>This Mail Manager version (<strong>'+VERSION+'</strong>) is not allowed by the admin on this computer.</p>'
        '<p>Please open the latest version: <strong>'+store.latest_allowed()+'</strong> (Start_Mail_Manager.cmd in its folder).</p>'
        '<p lang="ml">ഈ version (<strong>'+VERSION+'</strong>) admin അനുവദിച്ചിട്ടില്ല. പുതിയ version-ലേക്ക് update ചെയ്യുക: <strong>'+store.latest_allowed()+'</strong>.</p>'
        '<p>Your data is safe. Close this window.</p></main></body></html>').encode()
    def annotate(value,actor):
        # Sets owned by someone else are returned locked, so every edit control is disabled for this user.
        if isinstance(value,dict) and 'bags' in value and 'rev' in value and 'id' in value:
            value['owner']=value.get('created_by') or ''
            value['readOnly']=not store.can_edit(value,actor)
            if value['readOnly'] and not value.get('locked'):value['locked']=1;value['lockedReason']='owner'
        elif isinstance(value,dict) and isinstance(value.get('state'),dict):annotate(value['state'],actor)
        return value
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def send(self,data,status=200,ctype='application/json',extra=None):
            if ctype=='application/json':data=json.dumps(data).encode()
            self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'self' blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")
            for k,v in (extra or {}).items():self.send_header(k,v)
            self.end_headers();self.wfile.write(data)
        def valid(self):
            if demo:
                # Codespaces forwards https://<name>-<port>.app.github.dev to this port; accept only same-site requests.
                sites={self.headers.get('Host',''),self.headers.get('X-Forwarded-Host','')}-{''}
                o=self.headers.get('Origin')
                return self.path.startswith('/') and (o is None or o.split('://',1)[-1] in sites)
            return self.headers.get('Host')==host and self.path.startswith(prefix) and self.headers.get('Origin',origin)==origin
        def cookie_token(self):
            for part in self.headers.get('Cookie','').split(';'):
                k,_,v=part.strip().partition('=')
                if k=='mm_session':return v
            return ''
        def actor(self):
            return store.auth.session(self.cookie_token())
        def launcher_ok(self):
            return secrets.compare_digest(self.headers.get('X-Launcher-Key',''),launcher_key)
        def denied(self,message='Log in to continue.',status=401):
            return self.send({'error':message,'login':status==401},status)
        def do_GET(self):
            if not self.valid():return self.send({'error':'Access denied.'},403)
            name=self.path[len(prefix):].split('?',1)[0]
            if name=='ping':return self.send({'app':'Tirur Mail Manager','version':VERSION})
            protected=name=='backup.zip' or name.startswith('pdf/') or name.startswith('recovery-download/')
            who=self.actor() if protected else None
            if protected and not who:return self.denied()
            if name.startswith('recovery-download/') and who['role']!='admin':return self.denied('Admin only.',403)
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
            if blocked and (not name or name.endswith('.html')):return self.send(BLOCKED_PAGE,ctype='text/html')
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
                who=self.actor()
                if self.path==prefix+'restore-file':
                    if not who:return self.denied()
                    if who['role']!='admin':return self.denied('Only an admin can restore backups.',403)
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
                        result=store.restore_sqlite(target,who);store.auth.record(who['emp_id'],'restore-backup',str(result['count'])+' sets')
                    return self.send(result)
                if self.headers.get('Content-Type','').split(';')[0]!='application/json':raise ValueError('JSON required.')
                size=int(self.headers.get('Content-Length',0))
                if size<=0 or size>256*1024*1024:raise ValueError('Request exceeds 256 MB.')
                p=json.loads(self.rfile.read(size));act=p['action']
                if act in ('queue','exit') and self.launcher_ok() and (act=='exit' or p.get('operation','list')=='list'):who=who or {'emp_id':'LAUNCHER','name':'Launcher','role':'launcher'}
                elif blocked:return self.send({'error':'This version ('+VERSION+') is not allowed by the admin. Update to '+store.latest_allowed()+'.','update':True},403)
                elif act not in PUBLIC and not who:return self.denied()
                if act in ADMIN_ONLY and who['role']!='admin':return self.denied('Only an admin can do this.',403)
                extra=None
                if act=='whoami':result={'user':who and {k:who[k] for k in ('emp_id','name','role')},'needsSetup':store.auth.needs_setup(),'version':VERSION+(' DEMO (test data only)' if demo else '')}
                elif act=='setup-admin':
                    store.auth.setup_admin(p);tok,user=store.auth.login(p);result={'user':user}
                    extra={'Set-Cookie':'mm_session='+tok+'; Path='+prefix+'; HttpOnly; SameSite=Strict; Max-Age=43200'}
                elif act=='login':
                    tok,user=store.auth.login(p);result={'user':user}
                    extra={'Set-Cookie':'mm_session='+tok+'; Path='+prefix+'; HttpOnly; SameSite=Strict; Max-Age=43200'}
                elif act=='logout':
                    store.auth.logout(self.cookie_token(),who);result=True
                    extra={'Set-Cookie':'mm_session=; Path='+prefix+'; HttpOnly; SameSite=Strict; Max-Age=0'}
                elif act=='verify-password':
                    if str(p.get('emp_id','')).strip().upper()!=who['emp_id'] or not store.auth.verify(who['emp_id'],p.get('password')):raise PermissionError('Employee ID or password is incorrect.')
                    result=True
                elif act=='users':result=store.auth.manage(who,p) if p.get('operation') else store.auth.users()
                elif act=='audit':result=store.auth.audit(p.get('limit',500))
                elif act=='admin-sets':result=store.list_sets()
                elif act=='signup':result=store.auth.signup(p)
                elif act=='pending-signups':result=store.auth.pending()
                elif act=='signup-decision':result=store.auth.decide(who,p)
                elif act=='versions':result=store.set_versions(who,p['blocked']) if 'blocked' in p else store.versions()
                elif act=='dr-suggest':result=store.hide_dr_suggestion(p['hide']) if p.get('hide') else store.dr_suggestions()
                elif act=='apt-routes':
                    if 'mapping' in p:
                        if who['role']!='admin':raise PermissionError('Only an admin can change the APT setting.')
                        result=store.set_apt_routes(who,p['mapping'])
                    else:result=store.apt_routes()
                elif act=='newformat-columns':
                    if 'mapping' in p:
                        if who['role']!='admin':raise PermissionError('Only an admin can change the New format columns.')
                        result=store.set_column_map(who,p['mapping'])
                    else:result=store.column_map()
                elif act=='from-usage':result=store.from_usage(p.get('scope'))
                elif act=='state':result={'state':store.get(p.get('id')),'version':VERSION,'today':duty_date(),'user':{k:who[k] for k in ('emp_id','name','role')}}
                elif act=='sorter':
                    if p.get('operation') in ('new','save'):store.check_owner(store.get(p.get('setId')),who)
                    result=sorter_store.action(store.db,p)
                elif act=='from-offices':result=store.from_offices()
                elif act=='remember-from':result=store.remember_from_office(p['name'])
                elif act=='list':result=store.list_sets()
                elif act=='activate':result=store.activate(p['id'])
                elif act=='new':result=store.new_set(p,who)
                elif act=='mutate':result=store.mutate(p,who)
                elif act=='undo':result=store.undo(p,who)
                elif act=='untrash':result=store.untrash(p['id'],who)
                elif act=='search':result=store.search(p['q'])
                elif act=='backup':result=store.backup()
                elif act=='restore':result=store.restore(p['data'],who);store.auth.record(who['emp_id'],'restore-backup',str(result['count'])+' sets (JSON)')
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
                elif act=='recover':result=store.recover(p['name'],who);store.auth.record(who['emp_id'],'recover',p['name'])
                elif act=='exit':
                    result=True;threading.Thread(target=self.server.shutdown,daemon=True).start()
                else:raise ValueError('Unknown action.')
                self.send(annotate(result,who) if who and who.get('role')!='launcher' else result,extra=extra)
            except PermissionError as e:self.send({'error':str(e)},403)
            except (ValueError,KeyError,TypeError,sqlite3.IntegrityError,zipfile.BadZipFile) as e:self.send({'error':str(e)},400)
            except Exception:
                with open(folder/'errors.log','a') as f:traceback.print_exc(file=f)
                self.send({'error':'Could not complete this action. Your transaction was not partially saved. Check the recovery options or errors.log.'},500)
    http=HTTPServer(('127.0.0.1',args.port if demo else 0),Handler);host='127.0.0.1:'+str(http.server_port);origin='http://'+host;url=origin+prefix
    if demo:
        print('DEMO MODE (test data only): '+url+'  data: '+str(folder),flush=True)
        try:http.serve_forever()
        finally:store.db.close();http.server_close()
        return
    running.write_text(json.dumps({'url':url,'pid':os.getpid(),'launcherKey':launcher_key}));print(url,flush=True);open_window(url)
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
