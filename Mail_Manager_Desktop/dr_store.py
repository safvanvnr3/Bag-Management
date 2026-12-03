"""v2.6.0 DR Preparation (Daily Report of Mail Agent) and ER (Error Reports): validation, new-Set
defaults and suggestions. Stored per Set in extras: dr {office, reports}, er [..], drDefaults [..]
(carried to new Sets). Text is English (printable ASCII + new lines) so the PDF fonts print it exactly."""
import copy, json, re, uuid

DATE_RE = re.compile(r'\b\d{2}/\d{2}/\d{4}\b')
LIMITS = {'reports': 100, 'blocks': 60, 'runs': 400, 'chars': 6000, 'rows': 60, 'cols': 12, 'cell': 300}


def _id():
    return uuid.uuid4().hex


def _text(v, label, limit, newlines=False, blank=True):
    if not isinstance(v, str):
        raise ValueError(label + ' must be text.')
    bad = re.search(r'[^\x20-\x7e\n]' if newlines else r'[^\x20-\x7e]', v)
    if bad:
        raise ValueError(label + ': use English letters, digits and punctuation only (found "' + bad.group(0) + '").')
    if len(v) > limit or (not blank and not v.strip()):
        raise ValueError(label + ' must be ' + ('1-' if not blank else 'up to ') + str(limit) + ' characters.')
    return v


def _ident(v):
    if not isinstance(v, str) or not re.fullmatch(r'[A-Za-z0-9-]{1,64}', v):
        raise ValueError('Invalid DR identifier.')
    return v


def validate_blocks(blocks, where):
    if not isinstance(blocks, list) or len(blocks) > LIMITS['blocks']:
        raise ValueError(where + ': too many blocks.')
    for b in blocks:
        if not isinstance(b, dict):
            raise ValueError(where + ': invalid block.')
        if b.get('t') == 'p':
            runs = b.get('runs')
            if not isinstance(runs, list) or len(runs) > LIMITS['runs']:
                raise ValueError(where + ': invalid paragraph.')
            total = 0
            for r in runs:
                if not isinstance(r, dict):
                    raise ValueError(where + ': invalid paragraph text.')
                total += len(_text(r.get('text', ''), where + ' paragraph', LIMITS['chars'], True))
                for k in ('b', 'i', 'u'):
                    if type(r.get(k, False)) is not bool:
                        raise ValueError(where + ': invalid text style.')
            if total > LIMITS['chars']:
                raise ValueError(where + ': a paragraph is longer than ' + str(LIMITS['chars']) + ' characters.')
            if b.get('align', 'left') not in ('left', 'center', 'right') or b.get('size', 'normal') not in ('normal', 'large') or type(b.get('list', False)) is not bool:
                raise ValueError(where + ': invalid paragraph style.')
        elif b.get('t') == 'table':
            rows = b.get('rows')
            if not isinstance(rows, list) or not 1 <= len(rows) <= LIMITS['rows']:
                raise ValueError(where + ': a table needs 1-' + str(LIMITS['rows']) + ' rows.')
            width = len(rows[0]) if isinstance(rows[0], list) else 0
            if not 1 <= width <= LIMITS['cols']:
                raise ValueError(where + ': a table needs 1-' + str(LIMITS['cols']) + ' columns.')
            for row in rows:
                if not isinstance(row, list) or len(row) != width:
                    raise ValueError(where + ': every table row needs the same number of cells.')
                for c in row:
                    _text(c, where + ' table cell', LIMITS['cell'], True)
        else:
            raise ValueError(where + ': unknown block type.')


def validate_report(r, where, er=False):
    if not isinstance(r, dict):
        raise ValueError(where + ': invalid report.')
    _ident(r.get('id', ''))
    _text(r.get('heading', ''), where + ' heading', 200)
    validate_blocks(r.get('blocks', []), where)
    if er:
        _text(r.get('title', ''), where + ' ER title', 200)
        _text(r.get('src', ''), where + ' source', 64)
    else:
        _text(r.get('srm', ''), where + ' Orders by SRM', 1000, True)
        if 'er' in r:
            _ident(r['er'])


def validate(ex):
    dr = ex.get('dr')
    if dr is not None:
        if not isinstance(dr, dict):
            raise ValueError('Invalid DR.')
        _text(dr.get('office', ''), 'Name of the Mail Office/Section', 80)
        reps = dr.get('reports', [])
        if not isinstance(reps, list) or len(reps) > LIMITS['reports']:
            raise ValueError('Too many DR reports.')
        for i, r in enumerate(reps, 1):
            validate_report(r, 'DR report ' + str(i))
    er = ex.get('er', [])
    if not isinstance(er, list) or len(er) > LIMITS['reports']:
        raise ValueError('Invalid Error Reports.')
    for i, r in enumerate(er, 1):
        validate_report(r, 'ER ' + str(i), er=True)
    defs = ex.get('drDefaults', [])
    if not isinstance(defs, list) or len(defs) > 50:
        raise ValueError('Invalid default reports.')
    for i, d in enumerate(defs, 1):
        validate_report({**d, 'srm': ''}, 'Default report ' + str(i))
        _text(d.get('name', ''), 'Default report name', 80, blank=False)


def dated(text, day):
    """dd/mm/yyyy in a heading becomes the Set Date (day is ISO yyyy-mm-dd)."""
    return DATE_RE.sub('/'.join(reversed(day.split('-'))), text)


def suggested_office(set_name):
    m = re.search(r'([0-9]+[A-Za-z]?)\s*$', set_name or '')
    return 'MA TIRUR RMS/' + m.group(1).upper() if m else 'MA TIRUR RMS'


def from_default(d, day):
    """A default report in a new Set: heading date -> Set Date; tables keep the header row and the first
    column, other cells start empty."""
    blocks = []
    for b in d.get('blocks', []):
        b = copy.deepcopy(b)
        if b.get('t') == 'table':
            b['rows'] = [row if i == 0 else [c if j == 0 else '' for j, c in enumerate(row)] for i, row in enumerate(b['rows'])]
        blocks.append(b)
    return {'id': _id(), 'heading': dated(d.get('heading', ''), day), 'blocks': blocks, 'srm': '', 'fromDefault': d['id']}


def new_set_dr(source_extras, day, set_name):
    old = source_extras.get('dr') or {}
    defaults = source_extras.get('drDefaults') or []
    return {'office': old.get('office') or suggested_office(set_name), 'reports': [from_default(d, day) for d in defaults]}


def plain(runs):
    return ''.join(r.get('text', '') for r in runs)


def suggestions(db, hidden):
    """Headings (dates as {DATE}), paragraphs (with styling) and table cell values used in saved DRs/ERs,
    most used first."""
    heads, paras, cells = {}, {}, {}

    def add(store, key, value):
        if not key.strip() or key in hidden:
            return
        n, v = store.get(key, (0, value))
        store[key] = (n + 1, v)

    for (cfg,) in db.execute('SELECT config FROM sets WHERE deleted=0 ORDER BY created DESC LIMIT 400'):
        ex = json.loads(cfg).get('extras', {})
        for r in (ex.get('dr') or {}).get('reports', []) + ex.get('er', []) + ex.get('drDefaults', []):
            h = DATE_RE.sub('{DATE}', r.get('heading', '').strip())
            add(heads, h, h)
            for b in r.get('blocks', []):
                if b.get('t') == 'p':
                    t = plain(b.get('runs', [])).strip()
                    if 8 <= len(t):
                        add(paras, t, {'runs': b['runs'], 'align': b.get('align', 'left'), 'size': b.get('size', 'normal'), 'list': b.get('list', False)})
                elif b.get('t') == 'table':
                    for row in b.get('rows', []):
                        for c in row:
                            c = c.strip()
                            if 2 <= len(c) <= 60 and not re.fullmatch(r'[0-9:;.,/ -]+', c):
                                add(cells, c, c)
    top = lambda store, n: [{'key': k, 'value': v, 'count': c} for k, (c, v) in sorted(store.items(), key=lambda x: -x[1][0])[:n]]
    return {'headings': top(heads, 150), 'paragraphs': top(paras, 200), 'cells': top(cells, 300)}
