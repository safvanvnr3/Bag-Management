"""Independent MMS-sorter batches; operational bag counts are never changed."""
import copy, datetime, json, re, uuid

def plain(value, label, limit=500, blank=True):
    if not isinstance(value,str) or len(value)>limit or any(ord(c)<32 or ord(c)==127 for c in value) or (not blank and not value.strip()):
        raise ValueError('Invalid sorter '+label+'.')
    return value.strip()

def valid_id(value):
    if not isinstance(value,str) or not re.fullmatch(r'[A-Za-z0-9-]{1,100}',value):raise ValueError('Invalid sorter identifier.')
    return value

def validate(batch):
    if not isinstance(batch,dict):raise ValueError('Invalid sorter batch.')
    valid_id(batch.get('id'));plain(batch.get('name'),'batch name',120,False)
    plain(batch.get('created'),'created date',70,False)
    if type(batch.get('rev')) is not int or batch['rev']<0:raise ValueError('Invalid sorter revision.')
    files=batch.get('files');rows=batch.get('rows');choices=batch.get('choices');header=batch.get('header')
    if not isinstance(files,list) or len(files)>500 or not isinstance(rows,list) or len(rows)>50000:raise ValueError('Sorter limit: 500 files / 50,000 source rows per batch.')
    ids=set()
    for f in files:
        if not isinstance(f,dict):raise ValueError('Invalid sorter source file.')
        valid_id(f.get('id'))
        if f['id'] in ids:raise ValueError('Duplicate sorter file ID.')
        ids.add(f['id']);plain(f.get('name'),'filename',250,False);plain(f.get('error',''),'file error',1000)
        if f.get('kind') not in ('PDF','Excel','CSV'):raise ValueError('Invalid sorter file type.')
        if not re.fullmatch(r'[a-f0-9]{64}',f.get('hash','')):raise ValueError('Invalid sorter file checksum.')
        if type(f.get('count')) is not int or not 0<=f['count']<=50000:raise ValueError('Invalid sorter file count.')
    rowids=set()
    for r in rows:
        if not isinstance(r,dict):raise ValueError('Invalid sorter row.')
        valid_id(r.get('id'))
        if r['id'] in rowids or r.get('fileId') not in ids:raise ValueError('Invalid sorter row source.')
        rowids.add(r['id'])
        for key in ('bag','from','to','mailListId','type'):plain(r.get(key,''),key)
        for key in ('row','page'):
            if type(r.get(key)) is not int or not 0<=r[key]<=1000000:raise ValueError('Invalid sorter row location.')
        if type(r.get('excluded',False)) is not bool:raise ValueError('Invalid excluded row.')
        if 'original' in r:
            if not isinstance(r['original'],dict):raise ValueError('Invalid original row.')
            for key,value in r['original'].items():
                if key not in ('bag','from','to','mailListId','type'):raise ValueError('Invalid original field.')
                plain(value,'original field')
    if not isinstance(choices,dict) or len(choices)>50000:raise ValueError('Invalid sorter decisions.')
    byid={r['id']:r for r in rows}
    for bag,choice in choices.items():
        if not re.fullmatch(r'[A-Z]{3}[0-9]{10}',bag) or choice!='exclude' and (choice not in byid or byid[choice]['bag'].strip().upper()!=bag):raise ValueError('Invalid sorter duplicate selection.')
    if not isinstance(header,dict):raise ValueError('Invalid sorter Mail List header.')
    for key in ('from','to'):plain(header.get(key,''),key+' office',120)
    value=header.get('date','')
    if not isinstance(value,str) or (value and datetime.date.fromisoformat(value).isoformat()!=value):raise ValueError('Invalid sorter set date.')
    if len(json.dumps(batch))>35*1024*1024:raise ValueError('Sorter batch exceeds 35 MB.')
    return batch

def validate_archives(value):
    if not isinstance(value,list) or len(value)>10000:raise ValueError('Invalid sorter batch archive.')
    seen=set()
    for batch in value:
        validate(batch)
        if batch['id'] in seen:raise ValueError('Duplicate sorter batch ID.')
        seen.add(batch['id'])

def setup(db):
    db.execute('CREATE TABLE IF NOT EXISTS sorter_batches(id TEXT PRIMARY KEY,set_id TEXT REFERENCES sets(id) ON DELETE CASCADE,name TEXT,created TEXT,rev INTEGER,data TEXT)')
    db.execute('CREATE INDEX IF NOT EXISTS sorter_by_set ON sorter_batches(set_id)')
    db.commit()

def archives(db,sid):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE name='sorter_batches' AND type='table'").fetchone():return []
    return [json.loads(r[0]) for r in db.execute('SELECT data FROM sorter_batches WHERE set_id=? ORDER BY rowid',(sid,))]

def restore(db,sid,batches):
    validate_archives(batches)
    for batch in batches:
        b=copy.deepcopy(batch);b['id']=uuid.uuid4().hex;b['rev']=0
        db.execute('INSERT INTO sorter_batches VALUES(?,?,?,?,?,?)',(b['id'],sid,b['name'],b['created'],0,json.dumps(b)))

def action(db,p):
    sid=valid_id(p.get('setId'))
    if not db.execute('SELECT 1 FROM sets WHERE id=? AND deleted=0',(sid,)).fetchone():raise ValueError('Set not found.')
    op=p.get('operation','list')
    if op=='list':return [dict(r) for r in db.execute('SELECT id,name,created,rev FROM sorter_batches WHERE set_id=? ORDER BY rowid DESC',(sid,))]
    if op=='new':
        name=plain(p.get('name'),'batch name',120,False)
        b={'id':uuid.uuid4().hex,'name':name,'created':datetime.datetime.now().isoformat(timespec='seconds'),'rev':0,'files':[],'rows':[],'choices':{},'header':{'from':'','to':'','date':''}}
        with db:db.execute('INSERT INTO sorter_batches VALUES(?,?,?,?,?,?)',(b['id'],sid,name,b['created'],0,json.dumps(b)))
        return b
    bid=valid_id(p.get('batchId'))
    if op=='get':
        row=db.execute('SELECT data FROM sorter_batches WHERE id=? AND set_id=?',(bid,sid)).fetchone()
        if not row:raise ValueError('Sorter batch not found.')
        return json.loads(row[0])
    if op=='save':
        b=copy.deepcopy(validate(p.get('batch')))
        if b['id']!=bid:raise ValueError('Wrong sorter batch.')
        with db:
            db.execute('BEGIN IMMEDIATE')
            row=db.execute('SELECT rev,created FROM sorter_batches WHERE id=? AND set_id=?',(bid,sid)).fetchone()
            if not row or row['rev']!=b['rev']:raise ValueError('Sorter batch changed in another window. Reopen it before trying again.')
            b['created']=row['created'];b['rev']+=1
            db.execute('UPDATE sorter_batches SET name=?,rev=?,data=? WHERE id=? AND set_id=?',(b['name'],b['rev'],json.dumps(b),bid,sid))
        return b
    raise ValueError('Unknown sorter operation.')
