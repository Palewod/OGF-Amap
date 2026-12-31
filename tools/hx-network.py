"""Build the national transit overlay from Overpass elements in HX area 3600028652."""
from pathlib import Path
import gzip,json,collections,math,re,sys
sys.path.insert(0,'.hxlibs')
import shapely as sh
from shapely.geometry import Point,LineString
from shapely.ops import polygonize
def read(fn):
 d=json.loads(Path(fn+'.json').read_bytes())
 assert not d.get('remark'),d.get('remark')
 return d['elements']
border=read('huaxia-boundary')[0]
assert border['id']==28652
country=sh.union_all(list(polygonize([LineString([(p['lon'],p['lat']) for p in m['geometry']]) for m in border['members'] if m['role']=='outer'])))
sh.prepare(country)
def pt(p):return (round(p['lon']*1e6),round(p['lat']*1e6))
def name(t):return t.get('name:zh') or t.get('name','')
def inside(p):return bool(sh.intersects_xy(country,p[0]/1e6,p[1]/1e6))
def center(e):
 if 'lat' in e:return pt(e)
 if 'center' in e:return pt(e['center'])
 b=e['bounds']
 return pt(dict(lon=(b['minlon']+b['maxlon'])/2,lat=(b['minlat']+b['maxlat'])/2))
def mode(t):
 if t.get('highway')=='bus_stop' or t.get('amenity')=='bus_station' or t.get('bus')=='yes' and not t.get('railway'):return 'bus'
 if t.get('amenity')=='ferry_terminal' or t.get('ferry')=='yes':return 'ferry'
 for k in ('monorail','subway','tram','light_rail'):
  if t.get(k)=='yes' or k in (t.get('station'),t.get('railway')):return k
 return 'tram' if t.get('railway')=='tram_stop' else 'train'
stops={}
def add(e,p,k):
 t=e.get('tags',{})
 key=e['type'][0]+str(e['id'])
 if inside(p):stops[key]=dict(id=key,p=p,name=name(t),mode=k,ref=t.get('ref',''),routes=[],terminals=[])
areas=[]
exits=[]
for e in read('hx-sites')+read('hx-station'):
 if e['tags'].get('railway')=='subway_entrance':
  if e['type']=='node' and inside(pt(e)):exits.append(e)
  continue
 add(e,center(e),mode(e['tags']))
 if e['type']=='way' and e['tags'].get('public_transport')=='station' and 'w'+str(e['id']) in stops:
  ring=[[p['lon'],p['lat']] for p in e['geometry']]
  if len(ring)>=4 and ring[0]==ring[-1]:areas.append(dict(type='Feature',properties={},geometry=dict(type='Polygon',coordinates=[ring])))
Path('huaxia/stations.bin').write_bytes(gzip.compress(json.dumps(dict(type='FeatureCollection',features=areas),separators=(',',':')).encode(),6,mtime=0))
rail=[s for s in stops.values() if s["mode"] not in ("bus","ferry")]
tree=sh.STRtree([Point(s["p"]) for s in rail])
nodes={n['id']:n for n in read('hx-members')}
rels={e['id']:e for f in ('hx-urban','hx-train','hx-bus') for e in read(f)}
parents={m['ref']:r for r in rels.values() if r['tags'].get('type')=='route_master' for m in r['members'] if m['type']=='relation'}
closed={e['id']:e.get('tags',{}) for e in read('hx-closed')}
# The renderer merges directions. Resolve the badge once per service,
# independently of the order in which Overpass returns the relations.
BADGES={'circle_outline','circle','square','square_outline','rounded_outline','rounded'}
def badge(tags):
 value=tags.get('ogap:badge','').strip().lower()
 return value if value in BADGES else None

variants=collections.defaultdict(set)
for rid,master in parents.items():
 if rid in rels and (style:=badge(rels[rid]['tags'])):
  variants[master['id']].add(style)

routes=[];tracks={};skipped=[];groups={}
colors=['#ee5565','#21ad89','#29adeb','#e8922d','#9571d9','#4499fb','#d77fb1']
def link(s,i,terminal=False):
 if i not in s['routes']:s['routes'].append(i)
 if terminal and i not in s['terminals']:s['terminals'].append(i)
for rid,r in rels.items():
 if r['tags'].get('type')=='route_master':continue
 master=parents.get(rid,{})
 t={**master.get('tags',{}),**r['tags']};k=t['route']
 ways={};calls=[]
 for m in r['members']:
  role=m.get('role','')
  if m['type']=='way' and m['ref'] in closed:
   tags=closed[m['ref']]
   if tags.get('public_transport')=='station' or tags.get('railway')=='station':
    role='station'
   elif not tags.get('railway') and not tags.get('highway'):continue
  if m['type']=='node' or role.startswith(('stop','station','platform')):
   key=m['type'][0]+str(m['ref'])
   if key in stops:calls.append(key)
   elif m['type']=='node' and m['ref'] in nodes:
    e=nodes[m['ref']];u=e.get('tags',{})
    if k in ('bus','ferry') and (role.startswith(('stop','platform')) or u.get('highway')=='bus_stop'):
     add(e,pt(e),k)
     if key in stops:calls.append(key)
   continue
  if m['type']!='way':continue
  geom=m.get('geometry',[])
  if len(geom)<2 or not all(geom):continue
  p=list(map(pt,geom))
  if role in ('inner','outer') and p[0]==p[-1]:continue
  if not sh.intersects(country,LineString([(a/1e6,b/1e6) for a,b in p])):continue
  ways[m['ref']]=p
 if not ways:
  skipped.append(rid)
  if not calls:continue
 ref=t.get('ref','')
 tint=t.get('colour') or t.get('color') or ''
 if re.fullmatch('[0-9a-fA-F]{6}',tint):tint='#'+tint
 if not re.fullmatch('#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})|red|blue|green|yellow|orange|purple|pink|brown|teal',tint,re.I):tint=colors[master.get('id',rid)%len(colors)]
 group=master.get('id',rid)
 if group not in groups:
  if master:
   style=badge(master['tags'])
   if not style and len(variants[group])==1:style=next(iter(variants[group]))
  else:style=badge(t)
  groups[group]=len(routes)
  routes.append(dict(mode=k,color=tint,ref=ref,name=name(master.get('tags',{})) or name(t) or ref or str(rid),relations=[]))
  if style and style!='rounded':routes[-1]['badge']=style
 i=groups[group];routes[i]['relations'].append(str(rid))
 for wid,pts in ways.items():
  for j in range(0,len(pts)-1,63):
   entry=tracks.setdefault((wid,j),dict(p=[v for p in pts[j:j+64] for v in p],routes=[]))
   if i not in entry['routes']:entry['routes'].append(i)
 # Associate nearby station features without replacing them by synthetic stop positions.
 if ways and k not in ('bus','ferry'):
  line=sh.MultiLineString(list(ways.values()))
  ends=[list(ways.values())[0][0],list(ways.values())[-1][-1]]
  endpointNames={t.get('from'),t.get('to')}-{None,''}
  for key in tree.query(line,predicate='dwithin',distance=1050):
   s=rail[key]
   if s['id'] in calls or s['mode']!=k and not (s['mode']=='train' and k=='light_rail'):continue
   link(s,i,s['name'] in endpointNames or not calls and t.get('roundtrip')!='yes' and min(math.dist(s['p'],q) for q in ends)<800)
 for j,key in enumerate(calls):
  s=stops[key]
  if k=='bus' and s['mode']!='bus':continue
  s.setdefault('members',{}).setdefault(i,[]).append(str(rid))
  link(s,i,j in (0,len(calls)-1) and len(calls)>1 and calls[0]!=calls[-1] and t.get('roundtrip')!='yes')
for entry in tracks.values():
 p=entry['p']
 if len(p)>10:
  line=LineString(list(zip(p[::2],p[1::2])))
  entry['overview']=[int(v) for point in line.simplify(480,preserve_topology=False).coords for v in point]
from partition import exit_rows
out=dict(exits=exit_rows(exits),routes=routes,tracks=list(tracks.values()),stops=list(stops.values()))
assert routes and tracks and stops
print('relations',len(rels),'skipped without HX line geometry',skipped)
print('lines',collections.Counter(r['mode'] for r in routes),'segments',len(tracks),'stations',collections.Counter(s['mode'] for s in stops.values()),'terminals',sum(bool(s['terminals']) for s in stops.values()))
Path('huaxia/network.bin').write_bytes(gzip.compress(json.dumps(out,ensure_ascii=False,separators=(',',':')).encode(),6,mtime=0))


