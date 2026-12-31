"""Generate independently cacheable, viewport-local transit data for Pages."""
from collections import defaultdict
from pathlib import Path
import gzip, json, math, re, unicodedata
from shapely.geometry import LineString
from shapely.ops import linemerge

CELL = 500000  # half a degree, input in millionths
def key(x,y):
    return f'{int(x//CELL)}_{int(y//CELL)}'

def cells(points):
    xs,ys=points[::2],points[1::2]
    for a in range(min(xs)//CELL,max(xs)//CELL+1):
        for b in range(min(ys)//CELL,max(ys)//CELL+1):
            yield f'{a}_{b}'

def pack(value):
    return gzip.compress(json.dumps(value,ensure_ascii=False,separators=(',',':')).encode(),6,mtime=0)

def exit_rows(nodes):
    result=[]
    for e in nodes:
        t=e['tags']
        code=t.get('ref') or t.get('local_ref') or t.get('exit_ref')
        name=unicodedata.normalize('NFKC',code or t.get('name:zh') or t.get('name','')).strip()
        m=re.fullmatch(r'(?:出口|出入口|Exit)?\s*([A-Za-z]?\d{1,3}[A-Za-z]?|[A-Z])\s*(?:号|號)?(?:出入口|出口|口)?',name)
        label=m[1] if m else name if code else ''
        result.append([e['id'],round(e['lon']*1e6),round(e['lat']*1e6),label])
    return result

def exit_cells(rows):
    cells=defaultdict(list)
    for row in rows:cells[key(row[1],row[2])].append(row)
    return cells

def partition(out):
    def load(k):
        return json.loads(gzip.decompress((out/(k+'.bin')).read_bytes()))
    n=load('network')
    rail=defaultdict(list)
    pins=defaultdict(list)
    links=defaultdict(dict)
    areas=defaultdict(list)
    summary=defaultdict(list)
    def on_rail(i):
        return n['routes'][i]['mode'] not in ('bus','ferry')
    for idx,t in enumerate(n['tracks']):
        services=[i for i in t['routes'] if on_rail(i)]
        if not services: continue
        for k in cells(t['p']):
            rail[k].append([idx,t['p'],services])
        summary[tuple(services)].append(list(zip(t['p'][::2],t['p'][1::2])))
    for stop in n['stops']:
        k=key(*stop['p'])
        ids=[i for i in stop['routes'] if on_rail(i)]
        pins[k].append([stop['id'],*stop['p'],stop['name'],stop['mode'],stop['ref'],ids,
                        [i for i in stop['terminals'] if i in ids]])
        links[k][stop['id']]=stop.get('members',{})
    for i,f in enumerate(load('stations')['features']):
        coords=f['geometry']['coordinates'][0]
        for k in cells([round(v*1e6) for p in coords for v in p]):
            areas[k].append([i,coords])
    def styles(ids):
        result={}
        for i in set(ids):
            r=n['routes'][i]
            row=[r['mode'],r['color'],r['ref']]
            if r.get('badge'):row.append(r['badge'])
            result[i]=row
        return result
    files={}
    index={}
    def save(group,k,obj):
        name=group+'-'+k
        files['transit/'+name+'.bin']=pack(obj)
        index.setdefault(k,[]).append(group)
    for k,rows in rail.items():
        save('r',k,[rows,styles(i for _,_,ids in rows for i in ids)])
    for k,rows in pins.items():
        save('s',k,[rows,styles(i for row in rows for i in row[6])])
        # Direct relation memberships only. Never infer a service from proximity.
        calls=links[k]
        routeids={int(i) for memberships in calls.values() for i in memberships}
        if routeids:
            save('d',k,[{s:m for s,m in calls.items() if m},
                        {i:n['routes'][i] for i in routeids}])
    for k,rows in areas.items():save('a',k,rows)
    if 'exits' in n:
        for k,rows in exit_cells(n['exits']).items():save('e',k,rows)
    elif (out/'transit/index.bin').exists():
        # Manual repacks of the previous snapshot can predate embedded exits.
        for k,v in load('transit/index').items():
            if 'e' in v:save('e',k,load('transit/e-'+k))
    overview=[]
    for ids,lines in summary.items():
        merged=linemerge(lines)
        for line in getattr(merged,'geoms',[merged]):
            if line.is_empty:continue
            p=[round(v) for xy in line.simplify(1250,preserve_topology=False).coords for v in xy]
            if len(p)>=4:overview.append([len(overview),p,ids])
    files['transit/overview.bin']=pack([overview,styles(i for ids in summary for i in ids)])
    files['transit/index.bin']=pack({k:''.join(v) for k,v in index.items()})
    assert sum(map(len,pins.values()))==len(n['stops']) and overview
    print('Transit cells',len(index),'overview',len(files['transit/overview.bin']),'bytes')
    return files

if __name__=='__main__':
    out=Path('huaxia')
    for path,data in partition(out).items():
        (out/path).parent.mkdir(exist_ok=True)
        (out/path).write_bytes(data)

