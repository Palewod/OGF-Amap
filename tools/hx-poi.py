# Executed by hx-build.py with the same region and projection as the roads.
def inside(x,y):return hx.covers(Point(xy(x/1e6,y/1e6)))
pois=[p for p in network['pois'] if inside(p[1],p[2])]
stops=[s for s in network['stops'] if inside(*s['p'])]
tracks=[w for w in network['tracks'] if any(inside(x,y) for x,y in zip(w['p'][::2],w['p'][1::2]))]
ids=sorted(set(i for s in tracks+stops for i in s['routes']))
routes=[network['routes'][i] for i in ids]
for s in tracks+stops:
 for key in ('routes','terminals'):
  if key in s:s[key]=[ids.index(i) for i in s[key] if i in ids]
index=list(dict.fromkeys((n,x,y) for n,x,y,*_ in places if n and inside(x,y)))
for el in json.loads(Path('hx-cities.json').read_bytes())['elements']:
 if el['tags'].get('name'):index.append((el['tags']['name'],round(el['lon']*1e6),round(el['lat']*1e6)))
for name,obj in [('search',index),('network',dict(tracks=tracks,stops=stops,routes=routes))]:
 (out/(name+'.bin')).write_bytes(gzip.compress(json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
rows=[('poi',Point(xy(x/1e6,y/1e6)),dict(kind=k,name=n),12 if k in ('airport','hospital','park','museum') else 14) for k,x,y,n in pois]
print(collections.Counter(p[0] for p in pois),len(stops),len(tracks),len(routes))
pack('hx-poi',rows,12,14)
