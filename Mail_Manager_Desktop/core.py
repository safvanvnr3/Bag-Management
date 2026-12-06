"""Mail Manager 2: local, transactional SQLite storage. No network dependencies."""
import shutil
import sorter_store
import auth as auth_store
import guard
import dr_store
import base64, copy, datetime as dt, hashlib, json, re, sqlite3, uuid, zlib
from pathlib import Path

VERSION='2.7.1'
PDF_LAYOUT_VERSION='mail-list-v4'
HANDOVER_LAYOUT_VERSION='handover-v7'
REGULAR_LAYOUT_VERSION='regular-mail-v2'
MASTER_OPS=('masters','destination','officeOrder')
# v2.5.0 Section/RTN ML "New format" (MAIL_LIST.xlsx): 8 fixed columns; bag types mapped by code.
COLUMNS_LAYOUT_VERSION='handover-columns-v5'
NEW_FORMAT_COLUMNS=[('TB','TB','due'),('MAIL','MAIL BAG','due'),('BO','B/O BAG','due'),('AC','A/C BAG','due'),
                    ('PRCL','PRCL BAG','unusual'),('PKT','PKT BAG','unusual'),('SPL','SPL BAG','unusual'),('TC','T/C','unusual')]
DEFAULT_COLUMN_MAP={'AC TB':'TB','L':'MAIL','L/E':'MAIL','PL':'PRCL','PKT':'PKT','SPL':'SPL'}
RECEIPT_SIDES=('mms','section')
DESTINATION_GROUPS=('section','rtn','office')
SCAN_NUMBER=re.compile(r'[A-Z]{3}[0-9]{10}')
def print_layout(scope,add_time=False,pdf_format='existing'):
    if type(add_time) is not bool:raise ValueError('Invalid Add Time option.')
    if pdf_format not in ('existing','regular','columns'):raise ValueError('Invalid PDF format.')
    if pdf_format=='columns' and scope.startswith('mms:'):raise ValueError('New column format is for Section/RTN ML lists.')
    if pdf_format=='columns':return COLUMNS_LAYOUT_VERSION+('-time' if add_time else '')
    if scope in ('dr','er'):return scope+'-v1'
    base=REGULAR_LAYOUT_VERSION if scope.startswith('mms:') and pdf_format=='regular' else PDF_LAYOUT_VERSION if scope.startswith('mms:') or not scope else HANDOVER_LAYOUT_VERSION
    return base+('-time' if add_time else '')
def version_key(v):return tuple(int(x) for x in v.split('.'))
def uid():return uuid.uuid4().hex
def now():return dt.datetime.now().isoformat(timespec='seconds')
def duty_date():
    t=dt.datetime.now()
    return (t.date()-dt.timedelta(days=int(t.hour<6))).isoformat()
def text(v,label='Value',limit=70,blank=False):
    if not isinstance(v,str):raise ValueError(label+' must be text.')
    v=v.strip()
    if (not v and not blank) or len(v)>limit or any(ord(c)<32 or ord(c)>126 for c in v):raise ValueError(label+' must use English letters, digits or punctuation (up to '+str(limit)+' characters).')
    return v
def validate_note(note):
    if not isinstance(note,str) or len(note)>500 or len(note.split('\n'))>25 or any(ord(c)<32 and c not in ('\n',) or ord(c)==127 for c in note):
        raise ValueError('Note must be text of up to 500 characters and at most 25 lines.')
    return note

def validate_covering_note(note):
    if not isinstance(note,str) or len(note)>120 or any(ord(c)<32 or ord(c)==127 for c in note):
        raise ValueError('Covering note must be one line of up to 120 characters.')
    return note

def count(v,minimum=0):
    if type(v)!=int or not minimum<=v<=1000000:raise ValueError('Quantity must be a whole number from '+str(minimum)+' to 1,000,000.')
    return v
def date(v):
    if not isinstance(v,str) or dt.date.fromisoformat(v).isoformat()!=v:raise ValueError('Invalid set date.')
    return v
def pack(v):return json.dumps(v,separators=(',',':'),ensure_ascii=True)
def identifier(v):
    if not isinstance(v,str) or not re.fullmatch(r'[A-Za-z0-9-]{1,100}',v):raise ValueError('Invalid identifier.')
    return v

def bag_key(number):return hashlib.sha256(number.strip().upper().encode()).hexdigest()
def bag_keys(b):return [bag_key(b['number'])] if b.get('number') else b.get('importKeys',[])
def is_blood_type(t):return any(re.fullmatch(r'BLD|BLOOD|BLOODSAMPLES?|BLOODSAMPLEBAGS?|BLOODBAGS?',re.sub(r'[^A-Z0-9]','',str(t.get(k,'')).upper())) for k in ('code','label'))

class Store:
    def __init__(self,folder,seed=None):
        self.folder=Path(folder);self.folder.mkdir(parents=True,exist_ok=True)
        self.seed=seed or json.loads(Path(__file__).with_name('seed.json').read_text())
        self.path,self.moved_to_v3=guard.prepare(self.folder,self.folder/'recovery')
        self.db=sqlite3.connect(self.path)
        self.db.row_factory=sqlite3.Row
        self.db.execute('PRAGMA journal_mode=WAL');self.db.execute('PRAGMA foreign_keys=ON');self.db.execute('PRAGMA synchronous=FULL')
        self.db.executescript('''
        CREATE TABLE IF NOT EXISTS sets(id TEXT PRIMARY KEY,date TEXT,name TEXT,dispatch TEXT,config TEXT,rev INTEGER,locked INTEGER,deleted INTEGER,created TEXT,notes TEXT NOT NULL DEFAULT '{}',coveringNotes TEXT NOT NULL DEFAULT '{}',created_by TEXT NOT NULL DEFAULT '');
        CREATE TABLE IF NOT EXISTS bags(id TEXT PRIMARY KEY,set_id TEXT REFERENCES sets(id) ON DELETE CASCADE,scope TEXT,office TEXT,type TEXT,closed TEXT,number TEXT,number_key TEXT,qty INTEGER,batch TEXT,importKeys TEXT NOT NULL DEFAULT '[]');
        CREATE UNIQUE INDEX IF NOT EXISTS bag_unique ON bags(set_id,number_key);
        CREATE INDEX IF NOT EXISTS bag_search ON bags(number_key);
        CREATE INDEX IF NOT EXISTS bag_set ON bags(set_id);
        CREATE TABLE IF NOT EXISTS mls(id TEXT PRIMARY KEY,set_id TEXT REFERENCES sets(id) ON DELETE CASCADE,scope TEXT,from_office TEXT,to_office TEXT,mls INTEGER,bags INTEGER);
        CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY,set_id TEXT REFERENCES sets(id) ON DELETE CASCADE,name TEXT,created TEXT,added INTEGER);
        CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,set_id TEXT REFERENCES sets(id) ON DELETE CASCADE,label TEXT,before BLOB,created TEXT);
        CREATE TABLE IF NOT EXISTS prints(id TEXT PRIMARY KEY,set_id TEXT REFERENCES sets(id) ON DELETE CASCADE,scope TEXT,fingerprint TEXT,name TEXT,created TEXT,printed INTEGER,data BLOB,layoutVersion TEXT NOT NULL DEFAULT '');
        CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
        ''')
        sorter_store.setup(self.db)
        self.auth=auth_store.Auth(self.db)
        if self.db.execute('PRAGMA quick_check').fetchone()[0]!='ok':raise ValueError('The database needs recovery. Keep the data folder and restore a recovery copy.')
        columns={r['name'] for r in self.db.execute('PRAGMA table_info(sets)')}
        missing_notes='notes' not in columns
        missing_covering='coveringNotes' not in columns
        missing_bag='importKeys' not in {r['name'] for r in self.db.execute('PRAGMA table_info(bags)')}
        missing_pdf='layoutVersion' not in {r['name'] for r in self.db.execute('PRAGMA table_info(prints)')}
        if 'created_by' not in columns and not missing_notes:
            # v2.3.0: Set ownership. A validated recovery copy is taken before the column is added.
            self.recovery('before-v2-3-0')
            with self.db:self.db.execute('BEGIN IMMEDIATE');self.db.execute("ALTER TABLE sets ADD COLUMN created_by TEXT NOT NULL DEFAULT ''")
        if missing_bag or missing_pdf or missing_notes or missing_covering:
            self.recovery('before-v2-0-1')
            with self.db:
                self.db.execute('BEGIN IMMEDIATE')
                if missing_notes:self.db.execute("ALTER TABLE sets ADD COLUMN notes TEXT NOT NULL DEFAULT '{}'")
                if missing_covering:self.db.execute("ALTER TABLE sets ADD COLUMN coveringNotes TEXT NOT NULL DEFAULT '{}'")
                if missing_bag:self.db.execute("ALTER TABLE bags ADD COLUMN importKeys TEXT NOT NULL DEFAULT '[]'")
                if missing_pdf:self.db.execute("ALTER TABLE prints ADD COLUMN layoutVersion TEXT NOT NULL DEFAULT ''")
                if missing_notes and 'created_by' not in columns:self.db.execute("ALTER TABLE sets ADD COLUMN created_by TEXT NOT NULL DEFAULT ''")
        if not self.setting('from-offices-migrated'):
            names=[r[0] for r in self.db.execute('SELECT DISTINCT closed FROM bags')]
            names.extend(r[0] for r in self.db.execute('SELECT DISTINCT from_office FROM mls'))
            for r in self.db.execute('SELECT dispatch,config FROM sets'):
                names.append(r['dispatch']);names.extend(t.get('closed') for t in json.loads(r['config']).get('types',[]))
            with self.db:self.remember_from(names);self.setting('from-offices-migrated','1')
        if not self.db.execute('SELECT 1 FROM sets WHERE deleted=0').fetchone():self.new_set({'date':duty_date(),'name':self.seed.get('set','SET 2B')})
        if not self.setting('owner-reset-2.3.1'):
            # v2.3.1: Sets saved before the first admin was created are left without an owner (blank).
            first=self.db.execute("SELECT at FROM audit WHERE action='first-admin-setup' ORDER BY id LIMIT 1").fetchone()
            with self.db:
                if first:
                    # Sets made by a logged-in user have a 'set-new' log entry (date / name) and keep their owner.
                    made={(r[0],r[1]) for r in self.db.execute("SELECT emp_id,detail FROM audit WHERE action='set-new'")}
                    for r in self.db.execute("SELECT id,date,name,created_by FROM sets WHERE created<=? AND created_by<>''",(first[0],)).fetchall():
                        if (r['created_by'],r['date']+' / '+r['name']) not in made:self.db.execute("UPDATE sets SET created_by='' WHERE id=?",(r['id'],))
                self.setting('owner-reset-2.3.1','1')
        # Open today's Set if one exists (one Set per Set Date).
        today=self.db.execute('SELECT id FROM sets WHERE deleted=0 AND date=? ORDER BY created LIMIT 1',(duty_date(),)).fetchone()
        if today and self.setting('active')!=today[0]:
            with self.db:self.setting('active',today[0])
    def setting(self,key,value=None):
        if value is not None:self.db.execute('INSERT OR REPLACE INTO settings VALUES(?,?)',(key,str(value)));return
        r=self.db.execute('SELECT value FROM settings WHERE key=?',(key,)).fetchone();return r[0] if r else None
    def theme(self,value=None):
        choices=('clay','current','heritage','dark','postal')
        if value is not None:
            if value not in choices:raise ValueError('Invalid colour theme.')
            with self.db:self.setting('ui-theme',value)
        saved=self.setting('ui-theme')
        return saved if saved in choices else 'clay'  # v2.7.1: Clay is the default look
    def queue_action(self,p):
        action=p.get('operation','list')
        if action=='list':return [json.loads(r[0]) for r in self.db.execute("SELECT value FROM settings WHERE key LIKE 'scan:%'") if json.loads(r[0])['status']!='done']
        item=p['item'];key='scan:'+identifier(item['qid'])
        old=json.loads(self.setting(key) or 'null')
        if action=='enqueue':
            if old:return old
            if item['row'].get('number') and not re.fullmatch(r'[A-Za-z]{3}[0-9]{10}',item['row']['number']):raise ValueError('Bag number must contain 3 English letters followed by 10 digits, e.g. ABC1234567890.')
            identifier(item['sid'])
            candidate=self.get(item['sid'])
            if candidate['id']!=item['sid'] or candidate['locked']:raise ValueError('Open the correct set before queuing.')
            probe=dict(candidate);probe['bags']=[dict(item['row'],id=uid(),batch='')];self.validate(probe)
            item={'qid':item['qid'],'sid':item['sid'],'row':item['row'],'status':'pending','error':''}
        elif action=='failed':
            if not old:raise ValueError('Queued entry missing.')
            if old['status']=='done':return old
            item={**old,'status':'failed','error':str(item.get('error','Save failed'))[:500]}
        elif action=='discard':
            if old and old['status']!='done':
                with self.db:self.db.execute('DELETE FROM settings WHERE key=?',(key,))
            return True
        else:raise ValueError('Unknown queue operation.')
        with self.db:self.setting(key,pack(item))
        return item
    def health(self):
        return {'kind':'SQLite on this computer','bytes':sum(p.stat().st_size for p in self.folder.glob(guard.DATA_FILE+'*')),'free':shutil.disk_usage(self.folder).free,'lastBackup':self.setting('last-backup')}
    def backup_mark(self):
        with self.db:self.setting('last-backup',now())
        return self.health()
    def verify_backup(self,data):
        incoming=data.get('sets') if data.get('version')==2 else [self.legacy(s) for s in data.get('sessions',[])] if data.get('version')==1 else None
        if not isinstance(incoming,list) or not incoming:raise ValueError('Choose a non-empty v1/v2 backup.')
        for s in incoming:
            self.validate(s)
            for p in s.get('prints',[]):
                raw=base64.b64decode(p['data'],validate=True)
                if not raw.startswith(b'%PDF-') or len(raw)>30*1024*1024:raise ValueError('Invalid stored PDF.')
                for field,limit in [('name',180),('scope',110),('fingerprint',100),('created',70)]:text(p[field],field,limit)
        return {'sets':len(incoming),'bags':sum(b['qty'] for s in incoming for b in s['bags']),'pdfs':sum(len(s.get('prints',[])) for s in incoming)}
    def from_offices(self):
        return [r[0] for r in self.db.execute("SELECT value FROM settings WHERE key LIKE 'from-office:%' ORDER BY value COLLATE NOCASE")]
    def remember_from(self,names):
        names={text(n,'From office') for n in names if n}
        self.db.executemany('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE value<>excluded.value',[('from-office:'+n.upper(),n) for n in sorted(names)])
    def remember_from_office(self,name):
        with self.db:self.remember_from([text(name,'From office')])
        return self.from_offices()
    def config(self,source):
        return copy.deepcopy({k:source.get(k,{ } if k in ('destinations','aliases','extras') else []) for k in ('routes','offices','types','destinations','aliases','extras')})
    def get(self,sid=None):
        sid=sid or self.setting('active');r=self.db.execute('SELECT * FROM sets WHERE id=?',(sid,)).fetchone()
        if not r or r['deleted']:
            r=self.db.execute('SELECT * FROM sets WHERE deleted=0 ORDER BY created DESC LIMIT 1').fetchone()
        if not r:raise ValueError('Set not found.')
        s=dict(r);s.update(json.loads(s.pop('config')));s['notes']=json.loads(s.pop('notes','{}'));s['coveringNotes']=json.loads(s.pop('coveringNotes','{}'))
        s['bags']=[{k:v for k,v in dict(b).items() if k not in ('set_id','number_key')} for b in self.db.execute('SELECT * FROM bags WHERE set_id=? ORDER BY rowid',(s['id'],))]
        for b in s['bags']:
            receipts=json.loads(b.pop('importKeys','[]'))
            if receipts:b['importKeys']=receipts
        s['mls']=[{k:v for k,v in dict(m).items() if k!='set_id'} for m in self.db.execute('SELECT * FROM mls WHERE set_id=? ORDER BY rowid',(s['id'],))]
        s['batches']=[dict(b) for b in self.db.execute('SELECT id,name,created,added FROM batches WHERE set_id=? ORDER BY rowid DESC',(s['id'],))]
        s['canUndo']=bool(self.db.execute('SELECT 1 FROM events WHERE set_id=?',(s['id'],)).fetchone())
        return s
    def validate(self,s):
        sorter_store.validate_archives(s.get('sorterBatches',[]))
        identifier(s['id']);date(s['date']);text(s['name'],'Set name',35);text(s['dispatch'],'Despatch office')
        if type(s.get('locked',0)) not in (int,bool) or s.get('locked',0) not in (0,1):raise ValueError('Invalid set lock.')
        ids={}
        for kind in ('routes','offices','types'):
            items=s[kind]
            if not isinstance(items,list) or len(items)>2000:raise ValueError('Invalid '+kind)
            ids[kind]=set();names=set()
            for v in items:
                i=identifier(v['id'])
                if i in ids[kind]:raise ValueError('Duplicate '+kind+' ID.')
                ids[kind].add(i)
                n=text(v.get('code') if kind=='types' else v.get('name'),kind,70)
                key=(v.get('routeId','')+'|'+n).upper() if kind=='offices' else n.upper()
                if key in names:raise ValueError('Duplicate '+kind+' name.')
                names.add(key)
                if kind=='offices' and v['routeId'] not in ids['routes']:raise ValueError('Office MMS missing.')
                if kind=='types':text(v['label'],'Printed bag type',35);text(v.get('closed',''),'Closed By',blank=True)
        notes=s.get('notes',{})
        if not isinstance(notes,dict) or len(notes)>2000:raise ValueError('Invalid notes.');
        for office,note in notes.items():
            if office not in ids['offices']:raise ValueError('Note office not found.')
            validate_note(note)
            if not note.strip():raise ValueError('Remove empty notes instead of saving them.')
        covering=s.get('coveringNotes',{})
        if not isinstance(covering,dict) or len(covering)>2000:raise ValueError('Invalid covering notes.')
        for office,note in covering.items():
            if office not in ids['offices']:raise ValueError('Covering note office not found.')
            validate_covering_note(note)
            if not note.strip():raise ValueError('Remove empty covering notes instead of saving them.')
        dest=s.get('destinations',{})
        if not isinstance(dest,dict) or len(dest)>2000:raise ValueError('Invalid handover destinations.')
        for k,v in dest.items():identifier(k);text(v,'Destination')
        if len(set(v.upper() for v in dest.values()))!=len(dest):raise ValueError('Duplicate handover destination.')
        if not isinstance(s.get('aliases',{}),dict):raise ValueError('Invalid office aliases.')
        for alias,oid in s.get('aliases',{}).items():
            text(alias,'Office alias',150)
            if oid not in ids['offices']:raise ValueError('Office alias target missing.')
        # v2.7.0: offices that are not in Master data, for Section/RTN/Office pages only (not MMS).
        custom=s.get('extras',{}).get('customOffices',[]) if isinstance(s.get('extras',{}),dict) else []
        if not isinstance(custom,list) or len(custom)>2000:raise ValueError('Invalid Section/RTN offices.')
        ids['custom']=set();cnames=set()
        for o in custom:
            if not isinstance(o,dict):raise ValueError('Invalid Section/RTN office.')
            i=identifier(o.get('id'));n=text(o.get('name'),'Office name',70).upper()
            if i in ids['offices'] or i in ids['custom'] or n in cnames:raise ValueError('Duplicate Section/RTN office.')
            ids['custom'].add(i);cnames.add(n)
        handover_offices=ids['offices']|ids['custom']
        used=set();record_ids=set()
        if len(s['bags'])>50000 or len(s['mls'])>10000:raise ValueError('This set exceeds the supported record limit.')
        for b in s['bags']:
            identifier(b['id'])
            if b['id'] in record_ids:raise ValueError('Duplicate bag record ID.')
            record_ids.add(b['id'])
            if b['scope']!='mms' and b['scope'] not in dest:raise ValueError('Destination not found.')
            if b['office'] not in (ids['offices'] if b['scope']=='mms' else handover_offices) or b['type'] not in ids['types']:raise ValueError('Choose a destination office and bag type.')
            text(b['closed'],'From office');count(b['qty'],1)
            if b.get('number'):
                n=text(b['number'],'Bag number')
                if re.search(r'\s',n) or b['qty']!=1:raise ValueError('Numbered bags must have quantity 1 and no spaces in the bag number.')
            if 'importKeys' in b:
                keys=b['importKeys']
                if not isinstance(keys,list) or len(keys)>50000 or b.get('number') or any(not isinstance(k,str) or not re.fullmatch(r'[a-f0-9]{64}',k) for k in keys):raise ValueError('Invalid quantity import receipts.')
            for k in bag_keys(b):
                if k in used:raise ValueError('A bag is already recorded in this set.')
                used.add(k)
        mid=set()
        for m in s['mls']:
            identifier(m['id'])
            if m['id'] in mid or m['scope'] not in dest:raise ValueError('Invalid handover ML.')
            mid.add(m['id']);text(m['from_office'],'From office');text(m['to_office'],'To office');count(m['mls'],1);count(m['bags'])
        ex=s.get('extras',{})
        if not isinstance(ex,dict):raise ValueError('Invalid extra records.')
        dr_store.validate(ex)
        for key in ('receipts','templates','mlNotes','defaultMLs','defaultBags','bagNotes'):
            if not isinstance(ex.get(key,[]),list) or len(ex.get(key,[]))>10000:raise ValueError('Invalid extra records.')
        if not isinstance(s.get('created_by','') or '',str) or len(s.get('created_by') or '')>20:raise ValueError('Invalid set owner.')
        for row in ex.get('receipts',[]):
            identifier(row['id']);text(row['from'],'From');count(row['qty'],1)
            if row.get('side','mms') not in RECEIPT_SIDES:raise ValueError('Receipt must be MMS Side or Section / RTN.')
            if row['type'] not in ids['types']:raise ValueError('Invalid receipt bag type.')
        for row in ex.get('templates',[]):
            identifier(row['id']);text(row['from_office']);text(row['to_office']);count(row['mls'],1)
            if row['scope'] not in dest:raise ValueError('Invalid template destination.')
        for row in ex.get('mlNotes',[]):
            if row['id'] not in mid:raise ValueError('ML note entry missing.')
            text(row['note'],'ML note',120,True)
        groups=ex.get('destinationGroups',{})
        if not isinstance(groups,dict) or any(k not in dest or v not in DESTINATION_GROUPS for k,v in groups.items()):raise ValueError('Invalid handover destination group.')
        seen=set();keys=set()
        for row in ex.get('defaultMLs',[]):
            identifier(row['id']);text(row['from_office'],'Default ML From');text(row['to_office'],'Default ML To')
            if row['scope'] not in dest or row['id'] in seen:raise ValueError('Invalid default ML entry.')
            k=(row['scope'],row['from_office'].upper(),row['to_office'].upper())
            if k in keys:raise ValueError('Duplicate default ML entry.')
            seen.add(row['id']);keys.add(k)
        keys=set()
        for row in ex.get('defaultBags',[]):
            identifier(row['id']);text(row['closed'],'Default bag From')
            if row['scope'] not in dest or row['office'] not in handover_offices or row['type'] not in ids['types'] or row['id'] in seen:raise ValueError('Invalid default bag entry.')
            k=(row['scope'],row['office'],row['type'],row['closed'].upper())
            if k in keys:raise ValueError('Duplicate default bag entry.')
            seen.add(row['id']);keys.add(k)
        keys=set()
        for row in ex.get('bagNotes',[]):
            if row['scope'] not in dest or row['office'] not in handover_offices or row['type'] not in ids['types']:raise ValueError('Invalid bag note.')
            text(row['closed'],'Bag note From');text(row['note'],'Bag note',120)
            k=(row['scope'],row['office'],row['type'],row['closed'])
            if k in keys:raise ValueError('Duplicate bag note.')
            keys.add(k)
        bid=set()
        for b in s.get('batches',[]):
            identifier(b['id']);text(b['name'],'Batch name',200);count(b['added'])
            if b['id'] in bid:raise ValueError('Duplicate batch ID.')
            bid.add(b['id'])
    def write(self,s,validated=False):
        if not validated:self.validate(s)
        self.db.execute('INSERT INTO sets(id,date,name,dispatch,config,rev,locked,deleted,created,notes,coveringNotes,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET date=excluded.date,name=excluded.name,dispatch=excluded.dispatch,config=excluded.config,rev=excluded.rev,locked=excluded.locked,deleted=excluded.deleted,notes=excluded.notes,coveringNotes=excluded.coveringNotes,created_by=excluded.created_by',(s['id'],s['date'],s['name'],s['dispatch'],pack(self.config(s)),s.get('rev',0),int(s.get('locked',0)),int(s.get('deleted',0)),s.get('created',now()),pack(s.get('notes',{})),pack(s.get('coveringNotes',{})),str(s.get('created_by') or '')))
        # Compare persisted rows, delete/reinsert only changed records. No schema migration.
        specs={
            'bags':('id,set_id,scope,office,type,closed,number,number_key,qty,batch,importKeys',[(b['id'],s['id'],b['scope'],b['office'],b['type'],b['closed'],b.get('number') or None,b['number'].upper() if b.get('number') else None,b['qty'],b.get('batch',''),pack(b.get('importKeys',[]))) for b in s['bags']]),
            'mls':('id,set_id,scope,from_office,to_office,mls,bags',[(m['id'],s['id'],m['scope'],m['from_office'],m['to_office'],m['mls'],m['bags']) for m in s['mls']]),
            'batches':('id,set_id,name,created,added',[(b['id'],s['id'],b['name'],b.get('created',now()),b['added']) for b in s.get('batches',[])])}
        for table,(cols,rows) in specs.items():
            existing={r[0]:tuple(r) for r in self.db.execute('SELECT '+cols+' FROM '+table+' WHERE set_id=?',(s['id'],))}
            incoming={r[0]:r for r in rows}
            changed=[r for r in rows if existing.get(r[0])!=r]
            self.db.executemany('DELETE FROM '+table+' WHERE id=?',[(key,) for key,value in existing.items() if incoming.get(key)!=value])
            self.db.executemany('INSERT INTO '+table+'('+cols+') VALUES('+','.join('?' for _ in cols.split(','))+')',changed)
        self.remember_from([s['dispatch'],*[t.get('closed') for t in s['types']],*[b['closed'] for b in s['bags']],*[m['from_office'] for m in s['mls']],*[r['from'] for r in s.get('extras',{}).get('receipts',[])]])
    def date_taken(self,day,exclude=None):
        r=self.db.execute('SELECT id,name,created_by FROM sets WHERE deleted=0 AND date=? AND id<>? LIMIT 1',(day,exclude or '')).fetchone()
        return dict(r) if r else None
    def one_per_day(self,day,exclude=None):
        other=self.date_taken(day,exclude)
        if other:raise ValueError('A Set already exists for '+'-'.join(reversed(day.split('-')))+' ('+other['name']+', owner: '+(other['created_by'] or 'admin')+'). Only one Set is allowed per Set Date; open that Set instead.')
    def new_set(self,p,actor=None):
        day=date(p.get('date',duty_date()))
        self.one_per_day(day)
        source=self.get(p['source']) if p.get('source') else self.seed
        s={'created_by':actor['emp_id'] if actor else str(p.get('created_by') or ''),'id':uid(),'date':date(p.get('date',duty_date())),'name':text(p.get('name','SET 2B'),'Set name',35),'dispatch':source.get('dispatch','Tirur RMS L2U'),**self.config(source),'bags':[],'mls':[],'batches':[],'notes':{},'coveringNotes':{},'rev':0,'locked':0,'deleted':0,'created':now()}
        old=s.get('extras',{})
        s['extras']={k:copy.deepcopy(old[k]) for k in ('templates','defaultMLs','defaultBags','destinationGroups','drDefaults','customOffices') if k in old}
        s['extras']['dr']=dr_store.new_set_dr(old,s['date'],s['name'])  # v2.6.0: default reports, dated for this Set
        with self.db:
            self.write(s);self.setting('active',s['id'])
            if actor:self.auth.log(actor['emp_id'],'set-new',s['date']+' / '+s['name'])
        return self.get(s['id'])
    def activate(self,sid):
        if not self.db.execute('SELECT 1 FROM sets WHERE id=? AND deleted=0',(sid,)).fetchone():raise ValueError('Set not found.')
        with self.db:self.setting('active',sid)
        return self.get(sid)
    def from_usage(self,scope):
        """Most used From offices for one Handover destination, across all saved Sets (entries, newest spelling)."""
        if not isinstance(scope,str) or not scope:return []
        counts={}
        for sql in ("SELECT b.closed n,COUNT(*) c FROM bags b JOIN sets s ON s.id=b.set_id WHERE s.deleted=0 AND b.scope=? GROUP BY b.closed",
                    "SELECT m.from_office n,COUNT(*) c FROM mls m JOIN sets s ON s.id=m.set_id WHERE s.deleted=0 AND m.scope=? GROUP BY m.from_office"):
            for r in self.db.execute(sql,(scope,)):
                if not r['n']:continue
                k=r['n'].strip().upper();name,c=counts.get(k,(r['n'].strip(),0));counts[k]=(name,c+r['c'])
        return [{'name':n,'count':c} for n,c in sorted(counts.values(),key=lambda x:(-x[1],x[0].upper()))]
    # ---- v2.5.0: versions allowed by the admin ------------------------------------------------
    def versions(self):
        seen=json.loads(self.setting('versions-seen') or '{}');blocked=json.loads(self.setting('versions-blocked') or '[]')
        return {'seen':seen,'blocked':blocked,'current':VERSION,
                'allowed':sorted([v for v in seen if v not in blocked],key=version_key)}
    def record_version(self,version):
        seen=json.loads(self.setting('versions-seen') or '{}');seen[version]=now()
        with self.db:self.setting('versions-seen',json.dumps(seen))
    def version_allowed(self,version):
        return version not in json.loads(self.setting('versions-blocked') or '[]')
    def latest_allowed(self):
        allowed=self.versions()['allowed']
        return allowed[-1] if allowed else VERSION
    def set_versions(self,actor,blocked):
        if not isinstance(blocked,list) or any(not isinstance(v,str) or not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+',v) for v in blocked):raise ValueError('Invalid version list.')
        if VERSION in blocked:raise ValueError('You cannot block the version you are using ('+VERSION+').')
        seen=json.loads(self.setting('versions-seen') or '{}')
        blocked=sorted({v for v in blocked if v in seen},key=version_key)
        with self.db:
            self.setting('versions-blocked',json.dumps(blocked))
            self.auth.log(actor['emp_id'],'versions',('blocked: '+', '.join(blocked)) if blocked else 'all versions allowed')
        return self.versions()
    # ---- v2.5.0: New format column mapping ---------------------------------------------------
    def column_map(self):
        saved=self.setting('newformat-columns')
        return {'columns':[{'key':k,'label':l,'group':g} for k,l,g in NEW_FORMAT_COLUMNS],'mapping':json.loads(saved) if saved else dict(DEFAULT_COLUMN_MAP)}
    def column_hash(self):
        return hashlib.sha256(pack(sorted(self.column_map()['mapping'].items())).encode()).hexdigest()[:10]
    def set_column_map(self,actor,mapping):
        keys={k for k,_,_ in NEW_FORMAT_COLUMNS}
        if not isinstance(mapping,dict) or len(mapping)>500:raise ValueError('Invalid column mapping.')
        clean={}
        for code,col in mapping.items():
            text(code,'Bag type code',70)
            if col in ('',None):continue
            if col not in keys:raise ValueError('Unknown column for '+code+'.')
            clean[code.strip().upper()]=col
        with self.db:
            self.setting('newformat-columns',pack(clean))
            self.auth.log(actor['emp_id'],'newformat-columns',', '.join(k+'='+v for k,v in sorted(clean.items()))[:480])
        return self.column_map()
    # ---- v2.5.1: MMS Bag Sorter "For Despatching in APT" OFF -> MMS chosen by the admin -----------
    APT_OFFICES=('TIRURANGADISO','TANURMBRSO','PARPANANGADISO','ABDURAHIMANNAGARSO')
    def apt_routes(self):
        return json.loads(self.setting('apt-off-routes') or '{}')
    def set_apt_routes(self,actor,mapping):
        if not isinstance(mapping,dict):raise ValueError('Invalid APT setting.')
        clean={}
        for k,v in mapping.items():
            if k not in self.APT_OFFICES:raise ValueError('Unknown APT office.')
            if v in ('',None):continue
            clean[k]=text(v,'MMS name',70)
        with self.db:
            self.setting('apt-off-routes',pack(clean))
            self.auth.log(actor['emp_id'],'apt-off-routes',', '.join(k+'='+v for k,v in sorted(clean.items())) or 'office master')
        return clean
    def layout_current(self,scope,layout,add_time,pdf_format):
        if scope in ('dr','er'):return layout==scope+'-v1'
        if scope.startswith('mms:'):return layout==print_layout(scope,add_time,pdf_format)
        # Section/RTN ML: either format is current (each is generated from the same entries).
        return layout in (print_layout(scope,add_time,'existing'),print_layout(scope,add_time,'columns')+'-'+self.column_hash())
    def dr_suggestions(self):
        return dr_store.suggestions(self.db,set(json.loads(self.setting('dr-suggest-hidden') or '[]')))
    def hide_dr_suggestion(self,key):
        hidden=json.loads(self.setting('dr-suggest-hidden') or '[]')
        if isinstance(key,str) and key and key not in hidden:
            hidden.append(key[:6000])
            with self.db:self.setting('dr-suggest-hidden',json.dumps(hidden[-2000:]))
        return self.dr_suggestions()
    def list_sets(self):
        return [dict(r) for r in self.db.execute('SELECT s.id,s.date,s.name,s.locked,s.deleted,s.rev,s.created_by,(SELECT COALESCE(SUM(qty),0) FROM bags WHERE set_id=s.id) loose,(SELECT COALESCE(SUM(bags),0) FROM mls WHERE set_id=s.id) covered FROM sets s ORDER BY s.date DESC,s.created DESC')]
    def recovery(self,label,keep=None):
        folder=self.folder/'recovery';folder.mkdir(exist_ok=True)
        dest=folder/(dt.datetime.now().strftime('%Y%m%d-%H%M%S-%f')+'-'+label+'.sqlite')
        target=sqlite3.connect(dest)
        try:self.db.backup(target)
        finally:target.close()
        files=sorted(folder.glob('*.sqlite'));excess=max(0,len(files)-5)
        for f in files:
            if excess and (keep is None or f.resolve()!=Path(keep).resolve()):f.unlink();excess-=1
    def can_edit(self,s,actor):
        # v2.3.1: Sets saved before ownership (blank owner) stay shared: any logged-in user may edit them.
        return actor is None or actor['role']=='admin' or (s.get('created_by') or '') in ('',actor['emp_id'])
    def check_owner(self,s,actor):
        if not self.can_edit(s,actor):
            raise PermissionError('Read only: this Set belongs to '+(s.get('created_by') or 'another user')+'. Only its owner or an admin can change it.')
    def custom_office(self,s,p):
        """v2.7.0: an office that is not in Master data, for Section/RTN/Office pages of this Set (and the next
        Sets) only. Master data, MMS lists and the Quantity table of MMS do not change. A name already in Master
        data or already added returns that office."""
        name=re.sub(r'\s+',' ',text(p.get('name'),'Office name',70)).strip()
        for o in s['offices']:
            if o['name'].upper()==name.upper():return {'office':o['id'],'created':False}
        rows=s.setdefault('extras',{}).setdefault('customOffices',[])
        for o in rows:
            if o['name'].upper()==name.upper():return {'office':o['id'],'created':False}
        if len(rows)>=2000:raise ValueError('Too many Section/RTN offices in this Set.')
        o={'id':'x-'+uid()[:16],'name':name};rows.append(o)
        return {'office':o['id'],'created':True}
    def check_master(self,p,actor,label):
        if actor is None:return
        c=p.get('confirm') or {}
        if str(c.get('emp_id','')).strip().upper()!=actor['emp_id'] or not self.auth.verify(actor['emp_id'],c.get('password')):
            raise PermissionError('Master data change not confirmed: re-enter your own Employee ID and password.')
        if c.get('understood') is not True:raise PermissionError('Tick "I understand" to confirm the master data change.')
    def mutate(self,p,actor=None):
        op=p['op'];sid=p['id'];s=self.get(sid)
        if s['id']!=sid:raise ValueError('Set not found.')
        self.check_owner(s,actor)
        if op=='unlock' and actor and actor['role']!='admin':raise PermissionError('Only an admin can reopen a locked Set.')
        if op=='trash' and actor and actor['role']!='admin' and not s.get('created_by'):raise PermissionError('This Set has no owner. Only an admin can delete it.')
        if op=='handoverDefault' and actor and actor['role']!='admin':raise PermissionError('Only an admin can add or remove Default ML / Bag entries.')
        if op=='officeOrder' and actor and actor['role']!='admin':raise PermissionError('Only an admin can change the order of offices.')
        if op in MASTER_OPS:self.check_master(p,actor,op)
        if op=='setup' and p.get('date')!=s['date']:self.one_per_day(date(p.get('date')),sid)
        if p.get('queueId'):
            entry=json.loads(self.setting('scan:'+identifier(p['queueId'])) or 'null')
            if not entry or entry['sid']!=sid or p['op']!='add' or p.get('rows')!=[entry['row']]:raise ValueError('Queued entry does not match this request.')
            if entry['status']=='done':return {'state':s,'added':0,'replayed':True}
        if p.get('rev')!=s['rev']:raise ValueError('This set changed in another window. Refresh before saving.')
        if s['locked'] and op not in ('unlock','trash'):raise ValueError('This set is locked. Reopen it before editing.')
        if op in ('lock','trash','deleteBatch') or (op=='import' and not s['batches']):self.recovery(op)
        before={**s,'bags':list(s['bags'])} if op=='add' else copy.deepcopy(s);result={}
        if op in ('add','import'):
            rows=p['rows'];batch=uid() if op=='import' else ''
            if not isinstance(rows,list) or len(rows)>50000:raise ValueError('Invalid import rows.')
            existing={key:b for b in s['bags'] for key in bag_keys(b)};added=skipped=0;accepted=[]
            for raw in rows:
                b={k:raw.get(k,'') for k in ('scope','office','type','closed','number')};b['number']=str(b['number']).strip();b['closed']=str(b['closed']).strip();b['qty']=raw.get('qty',1);b['id']=uid();b['batch']=batch
                count(b['qty'],1)
                if p.get('quantitiesOnly') and (op!='import' or not b['number'] or b['qty']!=1):raise ValueError('Quantity-only import requires one numbered bag per source row.')
                if b['number']:
                    text(b['number'],'Bag number')
                    if re.search(r'\s',b['number']) or b['qty']!=1:raise ValueError('Numbered bags need quantity 1 and a number without spaces.')
                key=bag_key(b['number']) if b['number'] else '';old=existing.get(key)
                if old:
                    if all(old[k]==b[k] for k in ('scope','office','type','closed')) and p.get('skipDuplicates'):skipped+=1;continue
                    raise ValueError('Duplicate/conflicting bag '+b['number']+'. Check its office, type and From office.')
                accepted.append(b);added+=b['qty']
                if key:existing[key]=b
            if p.get('quantitiesOnly'):
                groups={}
                for b in accepted:
                    key=tuple(b[k] for k in ('scope','office','type','closed'))
                    if key not in groups:groups[key]={**b,'number':'','qty':0,'importKeys':[]}
                    groups[key]['qty']+=b['qty'];groups[key]['importKeys'].append(bag_key(b['number']))
                accepted=list(groups.values())
            s['bags'].extend(accepted)
            if batch and added:s['batches'].insert(0,{'id':batch,'name':text(p.get('filename','Imported batch'),'Filename',200),'created':now(),'added':added})
            result={'added':added,'skipped':skipped}
        elif op=='deleteBatch':
            batch_id=identifier(p.get('batchId'))
            batch=next((b for b in s['batches'] if b['id']==batch_id),None)
            if batch is None:raise ValueError('Import batch not found in this set.')
            removed=sum(b['qty'] for b in s['bags'] if b.get('batch')==batch_id)
            s['bags']=[b for b in s['bags'] if b.get('batch')!=batch_id]
            s['batches']=[b for b in s['batches'] if b['id']!=batch_id]
            result={'removed':removed}
        elif op=='edit':
            ids=set(p['ids']);found=0;patch=p.get('patch',{})
            for b in list(s['bags']):
                if b['id'] in ids:
                    found+=1
                    if p.get('remove'):s['bags'].remove(b);continue
                    for k in ('office','type','closed','scope'):
                        if k in patch:b[k]=patch[k]
                    if len(ids)==1:
                        if 'number' in patch:b['number']=patch['number']
                        if 'qty' in patch:b['qty']=patch['qty']
            if found!=len(ids):raise ValueError('A selected record is no longer available.')
        elif op=='split':
            b=next((x for x in s['bags'] if x['id']==p['record']),None)
            if not b or b.get('number'):raise ValueError('Only manual quantity rows can be split.')
            n=count(p['qty'],1)
            if n>=b['qty']:raise ValueError('Split quantity must be below the original quantity.')
            new=copy.deepcopy(b);new.update({k:v for k,v in p['patch'].items() if k in ('office','type','closed','scope')});new['id']=uid();new['qty']=n;b['qty']-=n
            if 'importKeys' in b:new['importKeys']=b['importKeys'][:n];b['importKeys']=b['importKeys'][n:]
            s['bags'].append(new)
        elif op=='table':
            scope=p['scope'];closed=text(p['closed'],'From office')
            for c in p['cells']:
                n=count(c['qty']);oid=c['office'];tid=c['type']
                if p.get('replace'):
                    matching=lambda b:b['scope']==scope and b['office']==oid and b['type']==tid and b['closed']==closed and not b.get('number')
                    protected=sum(b['qty'] for b in s['bags'] if matching(b) and (b.get('batch') or b.get('importKeys')))
                    if n<protected:raise ValueError('Quantity is below imported bags ('+str(protected)+'). Correct or delete the import batch first.')
                    n-=protected
                    s['bags']=[b for b in s['bags'] if not(matching(b) and not b.get('batch') and not b.get('importKeys'))]
                if n:s['bags'].append({'id':uid(),'scope':scope,'office':oid,'type':tid,'closed':closed,'number':'','qty':n,'batch':''})
        elif op=='ml':
            rid=p.get('record');old=next((m for m in s['mls'] if m['id']==rid),None)
            if rid and not old:raise ValueError('ML entry not found.')
            if old:s['mls'].remove(old)
            if p.get('remove'):s.setdefault('extras',{})['mlNotes']=[n for n in s.get('extras',{}).get('mlNotes',[]) if n['id']!=rid]
            if not p.get('remove'):s['mls'].append({'id':rid or uid(),**{k:p[k] for k in ('scope','from_office','to_office','mls','bags')}})
        elif op=='extras':
            s['extras']=copy.deepcopy(p['extras'])
        elif op=='customOffice':result=self.custom_office(s,p)
        elif op=='handoverDefault':result=self.handover_default(s,p)
        elif op=='handoverSave':result=self.handover_save(s,p)
        elif op=='dr':s.setdefault('extras',{})['dr']=copy.deepcopy(p['dr'])
        elif op=='er':s.setdefault('extras',{})['er']=copy.deepcopy(p['er'])
        elif op=='drDefaults':
            if actor and actor['role']!='admin':raise PermissionError('Only an admin can change the default reports.')
            s.setdefault('extras',{})['drDefaults']=copy.deepcopy(p['defaults'])
        elif op=='note':
            office=p['office'];note=validate_note(p['note'].replace('\r\n','\n').replace('\r','\n').strip())
            if office not in {o['id'] for o in s['offices']}:raise ValueError('Office not found in this set.')
            s.setdefault('notes',{})
            if note:s['notes'][office]=note
            else:s['notes'].pop(office,None)
        elif op=='coveringNote':
            office=p['office'];note=validate_covering_note(p['note'].strip())
            if office not in {o['id'] for o in s['offices']}:raise ValueError('Office not found in this set.')
            s.setdefault('coveringNotes',{})
            if note:s['coveringNotes'][office]=note
            else:s['coveringNotes'].pop(office,None)
        elif op=='setup':s.update({k:p[k] for k in ('date','name','dispatch')})
        elif op=='destination':
            action=p['operation'];key=p.get('key');name=p.get('name')
            group=p.get('group')
            if group is not None and group not in DESTINATION_GROUPS:raise ValueError('Choose Section, RTN or Office.')
            if action=='add':
                key=identifier(p['key']);name=text(name,'Destination name')
                if key in s['destinations']:raise ValueError('Destination ID already exists.')
                s['destinations'][key]=name
                if group:s.setdefault('extras',{}).setdefault('destinationGroups',{})[key]=group
            elif action=='edit':
                key=identifier(key)
                if key not in s['destinations']:raise ValueError('Destination no longer exists. Refresh the set.')
                s['destinations'][key]=text(name,'Destination name')
                if group:s.setdefault('extras',{}).setdefault('destinationGroups',{})[key]=group
            elif action=='delete':
                key=identifier(key)
                if key not in s['destinations']:raise ValueError('Destination no longer exists. Refresh the set.')
                if len(s['destinations'])<=1:raise ValueError('Keep at least one RMS / ICH / Section destination.')
                affected_bags=[b for b in s['bags'] if b['scope']==key]
                affected_mls=[m for m in s['mls'] if m['scope']==key]
                replacement=p.get('moveTo')
                if affected_bags or affected_mls:
                    if not replacement or replacement==key or replacement not in s['destinations']:
                        raise ValueError('Destination has bags or MLs. Choose another destination to transfer them before deletion.')
                    for b in affected_bags:b['scope']=replacement
                    for m in affected_mls:m['scope']=replacement
                elif replacement and (replacement==key or replacement not in s['destinations']):
                    raise ValueError('Choose another valid destination.')
                ex=s.setdefault('extras',{})
                ex['templates']=[dict(t,scope=replacement) if t['scope']==key else t for t in ex.get('templates',[]) if t['scope']!=key or replacement]
                ex.get('destinationGroups',{}).pop(key,None)
                for name_ in ('defaultMLs','defaultBags','bagNotes'):
                    if name_ in ex:
                        moved=[dict(t,scope=replacement) if t['scope']==key else t for t in ex[name_] if t['scope']!=key or replacement]
                        unique={};kf=(lambda t:(t['scope'],t['from_office'].upper(),t['to_office'].upper())) if name_=='defaultMLs' else (lambda t:(t['scope'],t['office'],t['type'],t['closed'].upper() if name_=='defaultBags' else t['closed']))
                        for t in moved:unique.setdefault(kf(t),t)
                        ex[name_]=list(unique.values())
                del s['destinations'][key]
                result={'movedBags':sum(b['qty'] for b in affected_bags),'movedMLs':len(affected_mls)}
            else:raise ValueError('Unknown destination operation.')
        elif op=='masters':
            updated=self.config(p['config']);updated['extras']=s.get('extras',{})
            missing=set(s['destinations'])-set(updated['destinations'])
            if missing:raise ValueError('Use Add or Edit Destination to delete destinations safely.')
            ex=copy.deepcopy(updated['extras']);oids={o['id'] for o in updated['offices']}|{o['id'] for o in ex.get('customOffices',[])};tids={t['id'] for t in updated['types']}
            for name_ in ('defaultBags','bagNotes'):
                if name_ in ex:ex[name_]=[r for r in ex[name_] if r['office'] in oids and r['type'] in tids]
            updated['extras']=ex
            s.update(updated)
        elif op=='officeOrder':
            # v2.7.0: new order of one MMS's offices (admin only). Offices of other MMS keep their places;
            # MMS PDFs, the Quantity table and office totals follow this order, and new Sets carry it.
            rid=p.get('routeId');ids=p.get('ids')
            if rid not in {r['id'] for r in s['routes']}:raise ValueError('MMS not found.')
            slots=[i for i,o in enumerate(s['offices']) if o['routeId']==rid]
            current={s['offices'][i]['id'] for i in slots}
            if not isinstance(ids,list) or len(ids)!=len(slots) or set(ids)!=current or not all(isinstance(x,str) for x in ids):
                raise ValueError('The office list changed. Refresh and arrange the order again.')
            by_id={o['id']:o for o in s['offices']};offices=list(s['offices'])
            for i,oid in zip(slots,ids):offices[i]=by_id[oid]
            s['offices']=offices
        elif op=='lock':s['locked']=1
        elif op=='unlock':s['locked']=0
        elif op=='trash':s['deleted']=1
        else:raise ValueError('Unknown change.')
        self.validate(s)
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            if self.db.execute('SELECT rev FROM sets WHERE id=?',(sid,)).fetchone()[0]!=p['rev']:raise ValueError('Set changed. Refresh.')
            before_ids={b['id'] for b in before['bags']}
            if op!='trash':
                self.db.execute('INSERT INTO events(set_id,label,before,created) VALUES(?,?,?,?)',(sid,op,zlib.compress(pack({'removeIds':[b['id'] for b in s['bags'] if b['id'] not in before_ids]} if op=='add' else before).encode()),now()))
                self.db.execute('DELETE FROM events WHERE set_id=? AND id NOT IN (SELECT id FROM events WHERE set_id=? ORDER BY id DESC LIMIT 20)',(sid,sid))
            s['rev']+=1;self.write(s,validated=True)
            if actor and op not in ('add',):
                detail=s['date']+' / '+s['name']+(' / '+str(p.get('operation','') or p.get('routeId','')) if op in MASTER_OPS+('handoverDefault',) else '')
                self.auth.log(actor['emp_id'],('MASTER-' if op in MASTER_OPS else 'set-')+op,detail)
            if p.get('queueId'):
                entry['status']='done';entry['error']='';self.setting('scan:'+p['queueId'],pack(entry))
        if op=='trash':
            if not self.db.execute('SELECT 1 FROM sets WHERE deleted=0').fetchone():return {'state':self.new_set({'date':duty_date(),'name':s['name']},actor),**result}
            active=self.get();self.activate(active['id']);return {'state':active,**result}
        return {'state':self.get(sid),**result}
    def handover_default(self,s,p):
        """Add or remove a reusable default entry. Only From/To(/Bag Type) carry to new sets."""
        scope=p.get('scope');action=p.get('operation');kind=p.get('kind')
        if scope not in s['destinations']:raise ValueError('Destination not found. Refresh the set.')
        ex=s.setdefault('extras',{})
        if kind=='ml':
            rows=ex.setdefault('defaultMLs',[])
            if action=='add':
                row={'id':uid(),'scope':scope,'from_office':text(p.get('from_office'),'From office'),'to_office':text(p.get('to_office'),'To office')}
                if any(r['scope']==scope and r['from_office'].upper()==row['from_office'].upper() and r['to_office'].upper()==row['to_office'].upper() for r in rows):raise ValueError('This default ML entry already exists for the destination.')
                rows.append(row);return {'default':row['id']}
        elif kind=='bag':
            rows=ex.setdefault('defaultBags',[])
            if action=='add':
                row={'id':uid(),'scope':scope,'closed':text(p.get('closed'),'From office'),'office':p.get('office'),'type':p.get('type')}
                if row['office'] not in {o['id'] for o in s['offices']}|{o['id'] for o in s.get('extras',{}).get('customOffices',[])}:raise ValueError('Choose the To office from the office list.')
                if row['type'] not in {t['id'] for t in s['types']}:raise ValueError('Choose a bag type.')
                if any(r['scope']==scope and r['office']==row['office'] and r['type']==row['type'] and r['closed'].upper()==row['closed'].upper() for r in rows):raise ValueError('This default bag entry already exists for the destination.')
                rows.append(row);return {'default':row['id']}
        else:raise ValueError('Unknown default entry type.')
        if action=='order':
            # v2.4.0: new order of this destination's default entries (admin only; carried to new Sets).
            ids=p.get('ids')
            if not isinstance(ids,list) or len(ids)!=len(set(ids)):raise ValueError('Invalid default entry order.')
            mapping={}
            if kind=='ml':
                # Older "regular ML templates" (tpl-…) become real default entries when they are ordered.
                for i,x in enumerate(ids):
                    if isinstance(x,str) and x.startswith('tpl-'):
                        t=next((t for t in ex.get('templates',[]) if 'tpl-'+t['id']==x and t['scope']==scope),None)
                        if not t:raise ValueError('Default entry not found. Refresh the set.')
                        row={'id':uid(),'scope':scope,'from_office':t['from_office'],'to_office':t['to_office']}
                        if not any(r['scope']==scope and r['from_office'].upper()==row['from_office'].upper() and r['to_office'].upper()==row['to_office'].upper() for r in rows):rows.append(row)
                        else:row=next(r for r in rows if r['scope']==scope and r['from_office'].upper()==row['from_office'].upper() and r['to_office'].upper()==row['to_office'].upper())
                        ex['templates']=[q for q in ex['templates'] if q['id']!=t['id']];mapping[x]=row['id'];ids[i]=row['id']
            mine=[r for r in rows if r['scope']==scope]
            if sorted(ids)!=sorted(r['id'] for r in mine):raise ValueError('The default entries changed. Refresh the set and try again.')
            by={r['id']:r for r in mine}
            ex['defaultMLs' if kind=='ml' else 'defaultBags']=[r for r in rows if r['scope']!=scope]+[by[i] for i in ids]
            return {'mapping':mapping}
        if action=='remove':
            rid=p.get('default')
            if not any(r['id']==rid and r['scope']==scope for r in rows):raise ValueError('Default entry not found. Refresh the set.')
            ex['defaultMLs' if kind=='ml' else 'defaultBags']=[r for r in rows if r['id']!=rid];return {}
        raise ValueError('Unknown default entry operation.')
    def handover_save(self,s,p):
        """Replace (never add to) the saved values of the listed entries, so repeated saves cannot double counts."""
        scope=p.get('scope')
        if scope not in s['destinations']:raise ValueError('Destination not found. Refresh the set.')
        ml_rows=p.get('mls',[]);bag_rows=p.get('bags',[])
        if not isinstance(ml_rows,list) or not isinstance(bag_rows,list) or len(ml_rows)>2000 or len(bag_rows)>2000:raise ValueError('Invalid handover entries.')
        ex=s.setdefault('extras',{});seen_ml=set();seen_bag=set()
        for r in ml_rows:
            frm=text(r.get('from_office'),'ML From office');to=text(r.get('to_office'),'ML To office');key=(frm.upper(),to.upper())
            if key in seen_ml:raise ValueError('ML entry '+frm+' -> '+to+' is listed twice.')
            seen_ml.add(key)
            mls=r.get('mls');bags=r.get('bags');note=text(r.get('note',''),'ML note',120,True)
            if mls is None and bags is None and note:raise ValueError('Enter No. of MLs for '+frm+' -> '+to+' before adding a note.')
            if mls is None and bags is not None:raise ValueError('Enter No. of MLs for '+frm+' -> '+to+'.')
            if mls is not None:count(mls,1)
            if bags is not None:count(bags)
            old=[m for m in s['mls'] if m['scope']==scope and (m['from_office'].upper(),m['to_office'].upper())==key]
            ids={m['id'] for m in old}
            s['mls']=[m for m in s['mls'] if m['id'] not in ids]
            ex['mlNotes']=[n for n in ex.get('mlNotes',[]) if n['id'] not in ids]
            if mls is not None:
                rid=old[0]['id'] if old else uid()
                s['mls'].append({'id':rid,'scope':scope,'from_office':frm,'to_office':to,'mls':mls,'bags':bags or 0})
                if note:ex['mlNotes'].append({'id':rid,'note':note})
        offices={o['id'] for o in s['offices']}|{o['id'] for o in s.get('extras',{}).get('customOffices',[])};types={t['id'] for t in s['types']}
        planned=[]
        for r in bag_rows:
            closed=text(r.get('closed'),'Bag From office');office=r.get('office');tid=r.get('type')
            if office not in offices or tid not in types:raise ValueError('Choose the To office and bag type from the lists.')
            triple=(office,tid,closed)
            if triple in seen_bag:raise ValueError('A bag entry is listed twice.')
            seen_bag.add(triple)
            numbers=r.get('numbers',[])
            if not isinstance(numbers,list) or len(numbers)>5000:raise ValueError('Invalid bag numbers.')
            clean=[];dup=set()
            for n in numbers:
                if not isinstance(n,str):raise ValueError('Invalid bag number.')
                n=n.strip().upper()
                if not n:continue
                if n in dup:raise ValueError('Bag '+n+' is entered twice.')
                dup.add(n);clean.append(n)
            total=r.get('total')
            if total is None:total=len(clean)
            count(total)
            if total<len(clean):raise ValueError('No. of Bags ('+str(total)+') is less than the '+str(len(clean))+' bag numbers entered.')
            note=text(r.get('note',''),'Bag note',120,True)
            if note and not total:raise ValueError('Enter the bags for '+closed+' before adding a note.')
            planned.append((triple,clean,total,note))
        for (office,tid,closed),numbers,total,note in planned:
            match=lambda b:b['scope']==scope and b['office']==office and b['type']==tid and b['closed']==closed
            mine=[b for b in s['bags'] if match(b)]
            numbered={b['number'].upper():b for b in mine if b.get('number')}
            protected=sum(b['qty'] for b in mine if not b.get('number') and (b.get('batch') or b.get('importKeys')))
            others={}
            for b in s['bags']:
                if b.get('number') and not match(b):others[b['number'].upper()]=b
            for n in numbers:
                if n in others:
                    o=others[n];where='Bag Entry' if o['scope']=='mms' else s['destinations'].get(o['scope'],'another destination')
                    raise ValueError('Bag '+n+' is already recorded in '+where+'. Record each numbered bag in one place.')
                if n not in numbered and not SCAN_NUMBER.fullmatch(n):raise ValueError('Bag number '+n+' must contain 3 English letters followed by 10 digits, e.g. ABC1234567890.')
            loose=total-len(numbers)
            if loose<protected:raise ValueError('No. of Bags is below the '+str(protected)+' imported bags without numbers for this entry. Correct or delete the import batch first.')
            keep=set(numbers)
            s['bags']=[b for b in s['bags'] if not match(b) or (b.get('number') and b['number'].upper() in keep) or (not b.get('number') and (b.get('batch') or b.get('importKeys')))]
            for n in numbers:
                if n not in numbered:s['bags'].append({'id':uid(),'scope':scope,'office':office,'type':tid,'closed':closed,'number':n,'qty':1,'batch':''})
            if loose-protected:s['bags'].append({'id':uid(),'scope':scope,'office':office,'type':tid,'closed':closed,'number':'','qty':loose-protected,'batch':''})
            notes=[n for n in ex.get('bagNotes',[]) if not(n['scope']==scope and n['office']==office and n['type']==tid and n['closed']==closed)]
            if note and total:notes.append({'scope':scope,'office':office,'type':tid,'closed':closed,'note':note})
            ex['bagNotes']=notes
        return {'savedMLs':len(ml_rows),'savedBags':len(bag_rows)}
    def undo(self,p,actor=None):
        s=self.get(p['id'])
        self.check_owner(s,actor)
        if s['locked'] or s['rev']!=p['rev']:raise ValueError('Reopen or refresh the set before undoing.')
        e=self.db.execute('SELECT * FROM events WHERE set_id=? ORDER BY id DESC LIMIT 1',(s['id'],)).fetchone()
        if not e:raise ValueError('No change available to undo.')
        old=json.loads(zlib.decompress(e['before']))
        if 'removeIds' in old:
            removed=set(old['removeIds']);old={**s,'bags':[b for b in s['bags'] if b['id'] not in removed]}
        old['rev']=s['rev']+1
        old['created_by']=s.get('created_by','')
        with self.db:
            self.write(old);self.db.execute('DELETE FROM events WHERE id=?',(e['id'],))
            if actor:self.auth.log(actor['emp_id'],'set-undo',s['date']+' / '+s['name'])
        return self.get(s['id'])
    def untrash(self,sid,actor=None):
        r=self.db.execute('SELECT date,name FROM sets WHERE id=? AND deleted=1',(sid,)).fetchone()
        if not r:raise ValueError('Deleted set not found.')
        self.one_per_day(r['date'],sid)
        with self.db:
            self.db.execute('UPDATE sets SET deleted=0,rev=rev+1 WHERE id=?',(sid,))
            if actor:self.auth.log(actor['emp_id'],'set-restore',r['date']+' / '+r['name'])
        return self.activate(sid)
    def search(self,q):
        q=q.strip()
        if not q:return []
        rows=self.db.execute('SELECT b.*,s.date,s.name,s.config,s.locked FROM bags b JOIN sets s ON s.id=b.set_id WHERE s.deleted=0 AND b.number_key=? ORDER BY s.date DESC LIMIT 200',(q.upper(),)).fetchall()
        if not rows:
            term='%'+q.replace('\\','\\\\').replace('%','\\%').replace('_','\\_')+'%'
            rows=self.db.execute("SELECT b.*,s.date,s.name,s.config,s.locked FROM bags b JOIN sets s ON s.id=b.set_id WHERE s.deleted=0 AND (b.number LIKE ? ESCAPE '\\' OR b.closed LIKE ? ESCAPE '\\' OR s.date LIKE ? ESCAPE '\\' OR s.name LIKE ? ESCAPE '\\' OR EXISTS(SELECT 1 FROM json_each(s.config,'$.offices') o WHERE json_extract(o.value,'$.id')=b.office AND json_extract(o.value,'$.name') LIKE ? ESCAPE '\\')) ORDER BY s.date DESC LIMIT 200",(term,)*5).fetchall()
        out=[]
        for r in rows:
            b=dict(r);cfg=json.loads(b.pop('config'));b['officeName']=next((o['name'] for o in cfg['offices'] if o['id']==b['office']),b['office']);b['typeName']=next((t['label'] for t in cfg['types'] if t['id']==b['type']),b['type']);out.append(b)
        return out
    def fingerprint(self,s,scope):
        if scope in ('dr','er'):
            ex=s.get('extras',{});part=ex.get('dr',{}) if scope=='dr' else ex.get('er',[])
            return hashlib.sha256(json.dumps({'date':s['date'],'name':s['name'],'dispatch':s['dispatch'],scope:part},sort_keys=True,separators=(',',':')).encode()).hexdigest()
        if scope.startswith('mms:'):
            rid=scope[4:];offices=[o for o in s['offices'] if o['routeId']==rid];oids={o['id'] for o in offices};bags=[b for b in s['bags'] if b['scope']=='mms' and b['office'] in oids];mls=[];dest=next((r['name'] for r in s['routes'] if r['id']==rid),'')
        else:bags=[b for b in s['bags'] if b['scope']==scope];mls=[m for m in s['mls'] if m['scope']==scope];offices=[o for o in s['offices'] if o['id'] in {b['office'] for b in bags}];dest=s['destinations'].get(scope,'')
        tid={b['type'] for b in bags}
        semantic={'date':s['date'],'name':s['name'],'dispatch':s['dispatch'],'dest':dest,'offices':offices,'types':[t for t in s['types'] if t['id'] in tid],'bags':sorted((b['office'],b['type'],b['closed'],b.get('number') or '',b['qty']) for b in bags),'mls':sorted((m['from_office'],m['to_office'],m['mls'],m['bags']) for m in mls)}
        notes=[n for n in s.get('extras',{}).get('mlNotes',[]) if n['id'] in {m['id'] for m in mls}]
        if notes:semantic['mlNotes']=sorted((next(m['from_office']+'|'+m['to_office'] for m in mls if m['id']==n['id']),n['note']) for n in notes)
        if not scope.startswith('mms:'):
            present={(b['office'],b['type'],b['closed']) for b in bags}
            bag_notes=sorted((n['office'],n['type'],n['closed'],n['note']) for n in s.get('extras',{}).get('bagNotes',[]) if n['scope']==scope and (n['office'],n['type'],n['closed']) in present)
            if bag_notes:semantic['bagNotes']=bag_notes
            # v2.4.0: the PDF follows the order of the default entries.
            ex=s.get('extras',{})
            order=[('ml',d['from_office'].upper(),d['to_office'].upper()) for d in ex.get('defaultMLs',[]) if d['scope']==scope]
            order+=[('tpl',t['from_office'].upper(),t['to_office'].upper()) for t in ex.get('templates',[]) if t['scope']==scope]
            order+=[('bag',d['office'],d['type'],d['closed']) for d in ex.get('defaultBags',[]) if d['scope']==scope]
            if order:semantic['defaultOrder']=order
        if scope.startswith('mms:'):
            ids={b['office'] for b in bags};notes={k:s.get('notes',{})[k] for k in sorted(s.get('notes',{})) if k in ids and s['notes'][k].strip()}
            if notes:semantic['notes']=notes
            covering={k:s.get('coveringNotes',{})[k] for k in sorted(s.get('coveringNotes',{})) if k in ids and s['coveringNotes'][k].strip()}
            if covering:semantic['coveringNotes']=covering
        encoded=(json.dumps(semantic,separators=(',',':'),ensure_ascii=False) if ('notes' in semantic or 'coveringNotes' in semantic) else pack(semantic))
        return hashlib.sha256(encoded.encode()).hexdigest()
    def save_print(self,p):
        if type(p.get("addTime",False)) is not bool:raise ValueError("Invalid Add Time option.")
        layout=print_layout(p['scope'],p.get('addTime',False),p.get('pdfFormat','existing'))
        if p.get('pdfFormat')=='columns':layout+='-'+self.column_hash()
        s=self.get(p['id'])
        if s['id']!=p['id']:raise ValueError('The set is no longer available.')
        if self.fingerprint(s,p['scope'])!=p['fingerprint']:raise ValueError('Entries changed during PDF generation. Generate the updated list again.')
        data=base64.b64decode(p['data'],validate=True)
        if not data.startswith(b'%PDF-') or len(data)>30*1024*1024:raise ValueError('Invalid PDF.')
        pid=uid()
        with self.db:self.db.execute('INSERT INTO prints(id,set_id,scope,fingerprint,name,created,printed,data,layoutVersion) VALUES(?,?,?,?,?,?,?,?,?)',(pid,s['id'],p['scope'],p['fingerprint'],text(p['name'],'PDF name',180),now(),0,data,layout))
        return {'id':pid}
    def needs_covering_notes(self,s,scope):
        if not scope.startswith('mms:'):return False
        offices={o['id'] for o in s['offices'] if o['routeId']==scope[4:]}
        return any(b['scope']=='mms' and b['office'] in offices and bool(s.get('coveringNotes',{}).get(b['office'])) for b in s['bags'])
    def needs_office_notes(self,s,scope):
        if not scope.startswith('mms:'):return False
        offices={o['id'] for o in s['offices'] if o['routeId']==scope[4:]}
        return any(b['scope']=='mms' and b['office'] in offices and bool(s.get('notes',{}).get(b['office'])) for b in s['bags'])
    def needs_blood_cover(self,s,scope):
        if not scope.startswith('mms:'):return False
        offices={o['id'] for o in s['offices'] if o['routeId']==scope[4:]};types={t['id'] for t in s['types'] if is_blood_type(t)}
        return any(b['scope']=='mms' and b['office'] in offices and b['type'] in types for b in s['bags'])
    def prints(self,sid,add_time=False,pdf_format='existing'):
        if type(add_time) is not bool:raise ValueError("Invalid Add Time option.")
        print_layout('',add_time,pdf_format)
        s=self.get(sid)
        return [{**dict(r),'current':(r['scope'].startswith('mms:') or r['scope'] in s['destinations'] or r['scope'] in ('dr','er')) and r['fingerprint']==self.fingerprint(s,r['scope']) and self.layout_current(r['scope'],r['layoutVersion'],add_time,pdf_format)} for r in self.db.execute('SELECT id,scope,fingerprint,name,created,printed,layoutVersion FROM prints WHERE set_id=? ORDER BY created DESC, rowid DESC',(sid,))]
    def backup(self):
        out={'version':2,'app':'Tirur Mail Manager','exported':now(),'fromOffices':self.from_offices(),'sets':[]}
        for r in self.db.execute('SELECT id FROM sets WHERE deleted=0'):
            s=self.get(r['id']);s['sorterBatches']=sorter_store.archives(self.db,s['id']);s['prints']=[{**{k:v for k,v in dict(p).items() if k not in ('set_id','data')},'data':base64.b64encode(p['data']).decode()} for p in self.db.execute('SELECT * FROM prints WHERE set_id=?',(r['id'],))];out['sets'].append(s)
        return out
    def legacy(self,old):
        s={'id':uid(),'date':old['date'],'name':old['set'],'dispatch':old['dispatch'],'routes':copy.deepcopy(old['routes']),'offices':copy.deepcopy(old['offices']),'types':copy.deepcopy(old['types']),'aliases':{},'destinations':{'2A':'MA Tirur RMS/2A','2B':'MA Tirur RMS/2B','ICH':'ICH Tirur',**old.get('mailDestinations',{})},'bags':[],'mls':[],'batches':[],'notes':{},'coveringNotes':{},'rev':0,'locked':0,'deleted':0,'created':now()}
        # Keep existing type labels and From offices, collapse old From-office variants.
        types={t['id']:t for t in s['types']};mapping={}
        for t in s['types']:mapping[t['id']]=t.get('fromBaseId') if t.get('fromBaseId') in types else t['id']
        s['types']=[t for t in s['types'] if mapping[t['id']]==t['id']]
        for scope,data in [('mms',old),*old.get('nextSet',{}).items()]:
            entries=data.get('entries',{});numbers=data.get('bagNumbers',{})
            for oid,c in numbers.items():
                for tid,ns in c.items():
                    if ns and (oid not in entries or tid not in entries[oid]):raise ValueError('Backup has bag numbers without counts.')
            for oid,c in entries.items():
                for tid,n in c.items():
                    count(n);ns=numbers.get(oid,{}).get(tid,[])
                    if len(ns)>n:raise ValueError('Backup number count exceeds total.')
                    if tid not in types:raise ValueError('Unknown bag type in backup.')
                    t=types[tid];base={'scope':scope,'office':oid,'type':mapping[tid],'closed':t.get('closed') or old['dispatch'],'batch':''}
                    for number in ns:s['bags'].append({'id':uid(),**base,'number':number,'qty':1})
                    if n>len(ns):s['bags'].append({'id':uid(),**base,'number':'','qty':n-len(ns)})
            for m in data.get('mailLists',[]):s['mls'].append({'id':uid(),'scope':scope,'from_office':m['from'],'to_office':m['to'],'mls':m['mls'],'bags':m['bags']})
        return s
    def owner_for(self,s,actor):
        o=str(s.get('created_by') or '')
        if o and self.auth.user(o):return o
        return actor['emp_id'] if actor else o
    def restore(self,data,actor=None):
        verified=self.verify_backup(data)
        names=data.get('fromOffices',[])
        if not isinstance(names,list) or len(names)>10000:raise ValueError('Invalid remembered From offices.')
        for n in names:text(n,'From office')
        if data.get('version')==1 and isinstance(data.get('sessions'),list):incoming=[self.legacy(s) for s in data['sessions']]
        elif data.get('version')==2 and isinstance(data.get('sets'),list):incoming=copy.deepcopy(data['sets'])
        else:raise ValueError('Choose a Mail Manager v1 or v2 JSON backup.')
        if not incoming:raise ValueError('Backup must contain at least one set.')
        for s in incoming:self.validate(s)
        self.recovery('restore');first=None
        with self.db:
            self.remember_from(names)
            for s in incoming:
                s['created_by']=self.owner_for(s,actor);s['id']=uid();s['rev']=0;s['deleted']=0;s['created']=now();first=first or s['id']
                batches={b['id']:uid() for b in s.get('batches',[])}
                for b in s['bags']:b['id']=uid();b['batch']=batches.get(b.get('batch'), '')
                for m in s['mls']:
                    old_id=m['id'];m['id']=uid()
                    for n in s.get('extras',{}).get('mlNotes',[]):
                        if n['id']==old_id:n['id']=m['id']
                for b in s.get('batches',[]):b['id']=batches[b['id']]
                self.write(s)
                sorter_store.restore(self.db,s['id'],s.get('sorterBatches',[]))
                for p in s.get('prints',[]):
                    b=base64.b64decode(p['data'],validate=True)
                    if not b.startswith(b'%PDF-') or len(b)>30*1024*1024:raise ValueError('Invalid stored PDF.')
                    self.db.execute('INSERT INTO prints(id,set_id,scope,fingerprint,name,created,printed,data,layoutVersion) VALUES(?,?,?,?,?,?,?,?,?)',(uid(),s['id'],p['scope'],p['fingerprint'],text(p['name'],'PDF name',180),p['created'],int(bool(p.get('printed'))),b,str(p.get('layoutVersion',''))))
            self.setting('active',first)
        return {'state':self.get(first),'count':len(incoming),'verified':verified}
    def recovery_list(self):return [{'name':p.name,'size':p.stat().st_size} for p in sorted((self.folder/'recovery').glob('*.sqlite'),reverse=True)]
    def recover(self,name,actor=None):
        if Path(name).name!=name or not name.endswith('.sqlite'):raise ValueError('Invalid recovery copy.')
        path=self.folder/'recovery'/name
        if not path.is_file():raise ValueError('Recovery copy not found.')
        return self.restore_sqlite(path,actor)

    def restore_sqlite(self,path,actor=None):
        """Read each set and PDF separately, so large backups do not fill memory."""
        old=object.__new__(Store);old.db=sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True);old.db.row_factory=sqlite3.Row
        try:
            if old.db.execute('PRAGMA quick_check').fetchone()[0]!='ok':raise ValueError('Backup database check failed.')
            ids=[r[0] for r in old.db.execute('SELECT id FROM sets WHERE deleted=0')]
            if not ids:raise ValueError('Backup must contain at least one non-deleted set.')
            self.recovery('restore',keep=path);first=None
            with self.db:
                self.remember_from(old.from_offices())
                for sid in ids:
                    s=old.get(sid);self.validate(s);s['created_by']=self.owner_for(s,actor);s['id']=uid();s['rev']=0;s['deleted']=0;s['created']=now();first=first or s['id']
                    batches={b['id']:uid() for b in s.get('batches',[])}
                    for b in s['bags']:b['id']=uid();b['batch']=batches.get(b.get('batch'),'')
                    for m in s['mls']:
                        old_id=m['id'];m['id']=uid()
                        for n in s.get('extras',{}).get('mlNotes',[]):
                            if n['id']==old_id:n['id']=m['id']
                    for b in s.get('batches',[]):b['id']=batches[b['id']]
                    self.write(s)
                    sorter_store.restore(self.db,s['id'],sorter_store.archives(old.db,sid))
                    for p in old.db.execute('SELECT * FROM prints WHERE set_id=?',(sid,)):
                        data=p['data']
                        if not isinstance(data,bytes) or not data.startswith(b'%PDF-') or len(data)>30*1024*1024:raise ValueError('Invalid stored PDF in backup.')
                        self.db.execute('INSERT INTO prints(id,set_id,scope,fingerprint,name,created,printed,data,layoutVersion) VALUES(?,?,?,?,?,?,?,?,?)',(uid(),s['id'],p['scope'],p['fingerprint'],text(p['name'],'PDF name',180),p['created'],int(bool(p['printed'])),data,p['layoutVersion'] if 'layoutVersion' in p.keys() else ''))
                self.setting('active',first)
            return {'state':self.get(first),'count':len(ids)}
        except sqlite3.DatabaseError as e:raise ValueError('This is not a readable Mail Manager database backup.') from e
        finally:old.db.close()
