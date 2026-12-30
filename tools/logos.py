"""Match registered tags at build time. Publish only IDs and branded POI positions."""
from collections import defaultdict
from pathlib import Path
import json, re
from partition import key

operators = {'金沙铁路交通股份有限公司':'jinsha', '高全达通天南有限公司高阳分公司':'gaoquan'}
brands = {'高全达通':'gaoquan'}

def lookup(tags, rail=False):
    for field, table in ([('operator',operators)] if rail else [('brand',brands),('operator',operators)]):
        for value in tags.get(field,'').split(';'):
            if value.strip() in table:
                return table[value.strip()]

def query_body():
    names = '|'.join(re.escape(k) for k in [*operators,*brands])
    return '('+''.join(f'nwr(area.a)[{tag}~"{names}"][{kind}];' for tag in ('brand','operator')
                       for kind in ('amenity','office','shop','tourism','leisure','healthcare'))+');out center;'

def operator_marks(relations, stations):
    'Resolve route operators only for direct members, never nearby geometry.'
    parents = defaultdict(list)
    for rel in relations:
        t = rel.get('tags', {})
        if t.get('type') == 'route_master' and t.get('operator'):
            for m in rel.get('members', []):
                if m['type']=='relation':
                    parents[m['ref']].append(t['operator'])
    result=defaultdict(dict)
    for rel in relations:
        t=rel.get('tags', {})
        if t.get('type')!='route': continue
        mode=t.get('route')
        if mode not in ('subway','train','light_rail','tram','monorail','bus','ferry','railway'): continue
        names=t.get('operator','').strip() or ';'.join(parents[rel['id']])
        for name in map(str.strip,names.split(';')):
            if not name: continue
            mark=operators.get(name) or '@'+('train' if mode=='railway' else mode)
            for m in rel.get('members',[]):
                if m['type']=='way' and m.get('role','') in ('forward','backward'): continue
                ident=m['type'][0]+str(m['ref'])
                if ident in stations:result[ident].setdefault(name,mark)
    return result

def build_logos(elements, relations=()):
    elements=list(elements)
    marks=operator_marks(relations,{e['type'][0]+str(e['id']) for e in elements})
    cells = defaultdict(lambda: [{},[]])
    seen=set()
    for e in elements:
        t=e.get('tags',{})
        rail=t.get('railway') in ('station','halt','tram_stop') or t.get('public_transport')=='station' and t.get('bus')!='yes' and t.get('ferry')!='yes'
        logo=lookup(t,rail)
        ident=e['type'][0]+str(e['id'])
        choices=sorted(set(marks.get(ident,{}).values()),key=lambda v:(v.startswith('@'),v))
        if choices:
            if len(choices)>1: logo=choices
            elif not choices[0].startswith('@'): logo=choices[0]
        if not logo: continue
        p=e.get('center') or e
        if 'lat' not in p:
            b=e['bounds']
            p={k:(b['min'+k]+b['max'+k])/2 for k in ('lat','lon')}
        x,y=round(p['lon']*1e6),round(p['lat']*1e6)
        if ident in seen: continue
        seen.add(ident)
        if rail or t.get('highway')=='bus_stop' or t.get('amenity') in ('bus_station','ferry_terminal') or t.get('public_transport')=='station':
            cells[key(x,y)][0][ident]=logo
        elif any(k in t for k in ('amenity','office','shop','tourism','leisure','healthcare')):
            label=t.get('name:zh') or t.get('name') or t.get('brand','')
            cells[key(x,y)][1].append([ident,x,y,label,logo])
    return {'logos/'+k+'.json':json.dumps(v,ensure_ascii=False,separators=(',',':')).encode() for k,v in sorted(cells.items())}

def manifest(files):
    return 'const logoCells=new Set('+json.dumps([Path(k).stem for k in files if k.startswith('logos/')],separators=(',',':'))+')'
