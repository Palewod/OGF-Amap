"""Build the offline Hong Kong West sample. Run from OGF-Amap."""
import xml.etree.ElementTree as E,json,sys
from pathlib import Path
src=Path(sys.argv[1] if len(sys.argv)>1 else '测试用地图/测试用本地地图.osm')
r=E.parse(src).getroot()
tokyo=src.stem=='测试用地图2'
third=src.stem=='测试用地图3'
def inside(p):
 if third:return True
 return 139753000<p[0]<139784000 and 35669000<p[1]<35703000 if tokyo else 114108000<p[0]<114156000 and 22267000<p[1]<22295000
def tags(e):return {a.get('k'):a.get('v') for a in e.findall('tag')}
nodes={e.get('id'):(round(float(e.get('lon'))*1e6),round(float(e.get('lat'))*1e6)) for e in r.findall('node') if e.get('action')!='delete'}
ways={w.get('id'):([nodes.get(a.get('ref')) for a in w.findall('nd')],tags(w)) for w in r.findall('way') if w.get('action')!='delete'}
lines=[];names=[];signals={}
def join(parts,reverse=True):
 while parts:
  p=parts.pop()
  while p[0]!=p[-1]:
   for i,q in enumerate(parts):
    if p[-1]==q[0]:p=p+q[1:]
    elif p[0]==q[-1]:p=q+p[1:]
    elif reverse and p[-1]==q[-1]:p=p+q[-2::-1]
    elif reverse and p[0]==q[0]:p=q[::-1]+p[1:]
    else:continue
    parts.pop(i);break
   else:break
  yield p
pois=[]
amenities={k:v for v,keys in {
 'food':'restaurant fast_food food_court', 'coffee':'cafe', 'bar':'bar pub biergarten',
 'hospital':'hospital', 'medical':'clinic doctors dentist pharmacy', 'school':'school kindergarten university college',
 'fuel':'fuel','shop':'marketplace','bus':'bus_station','library':'library',
 'parking':'parking','ferry':'ferry_terminal','bank':'bank atm','theatre':'theatre cinema arts_centre',
 'toilet':'toilets','post':'post_office'}.items() for k in keys.split()}
def category(t):
 if t.get('railway') in ('station','halt','tram_stop','subway_entrance'):return
 if t.get('highway')=='bus_stop' or t.get('public_transport') in ('station','platform') and t.get('bus')=='yes':return 'bus'
 if t.get('aeroway')=='aerodrome':return 'airport'
 if t.get('amenity') in amenities:return amenities[t['amenity']]
 if t.get('leisure') in ('park','garden','nature_reserve'):return 'park'
 if t.get('tourism') in ('museum','gallery'):return 'museum'
 if t.get('tourism') in ('hotel','hostel','guest_house','motel','apartment') or t.get('building')=='hotel':return 'hotel'
 if t.get('tourism') in ('attraction','viewpoint','zoo','theme_park') or t.get('historic') in ('monument','castle','memorial'):return 'sight'
 if t.get('shop') not in (None,'no','vacant','closed'):return 'shop'
 if t.get('healthcare') not in (None,'no'):return 'medical'
 if t.get('leisure') in ('fitness_centre','sports_centre','stadium'):return 'sport'
 if t.get('building')=='office' or t.get('office') not in (None,'no'):return 'office'
def label(t,p,rank):
 name=t.get('name:zh') or t.get('name','').split(' ')[0] if t.get('name:zh') or t.get('name','')[:1]>'~' else t.get('name')
 if not inside(p):return
 kind=category(t)
 if kind:
  name=t.get('name:zh') or t.get('name:zh-Hans') or t.get('name') or t.get('brand','')
  pois.append([kind,*p,name])
 if name:
  names.append([name,*p,rank,' '.join(t.get(k,'') for k in ('name','name:zh-Hans','name:en')),kind])
def rank(t):
 return 0 if t.get('place')=='suburb' else 1 if t.get('railway')=='station' else 2 if t.get('place') or t.get('natural')=='peak' else 4 if t.get('amenity') in ('school','hospital','university') or t.get('railway')=='tram_stop' else 6
for e in r.findall('node'):
 if e.get('id') in nodes and len(e):
  t=tags(e)
  if t.get('highway')=='traffic_signals' or t.get('traffic_signals')=='signal':
   signals[e.get('id')]={'tags':{k:v for k,v in t.items() if k in ('highway','traffic_signals','traffic_signals:direction','direction')}}
  label(t,nodes[e.get('id')],rank(t))
def feature(p,t,holes=[],ids=None):
 if len(p)<2 or None in p:return
 h=t.get('highway','').split('_link')[0];a=t.get('landuse');n=t.get('natural');rail=t.get('railway')
 closed=p[0]==p[-1];k=None
 if closed and (t.get('building','no')!='no' or t.get('building:part','no')!='no'):k='building'
 elif closed and (n=='water' or a=='reservoir'):k='water'
 elif closed and (n in ('wood','grassland','scrub','heath') or a in ('forest','grass','recreation_ground','flowerbed') or t.get('leisure') in ('park','garden','pitch','playground','golf_course')):k='park'
 elif closed and (a in ('commercial','retail','industrial','residential') or t.get('amenity') in ('school','hospital','university')):k='block'
 elif t.get('waterway'):k='stream'
 elif rail in ('rail','tram','subway','light_rail','monorail'):k='metro' if rail=='subway' else 'rail'
 elif h in ('motorway','trunk','primary'):k='major'
 elif h in ('secondary','tertiary'):k='avenue'
 elif h in ('unclassified','residential','living_street','road'):k='street'
 elif h=='service':k='service'
 elif h in ('steps','footway','pedestrian','path','cycleway'):k='path'
 elif t.get('man_made') in ('pier','breakwater'):k='pier'
 priority=rank(t)
 if h:priority=3 if k in ('major','avenue') else 5
 if k=='park':priority=4
 label(t,p[len(p)//2] if not closed else tuple(round(sum(v[:-1])/(len(p)-1)) for v in zip(*p)),priority)
 # Keep the station footprint independent from building height and layer.
 if closed and (t.get('public_transport')=='station' or (t.get('building')=='train_station' and t.get('location')=='underground')):
  lines.append(['stationArea',[v for xy in p for v in xy],0,[[v for xy in ring for v in xy] for ring in holes]])
 if not k:return
 layer=-1 if t.get('tunnel','no')!='no' or k=='metro' else 1 if t.get('bridge','no')!='no' else 0
 if t.get('layer','').lstrip('-').isdigit():layer=int(t['layer'])
 # Only classify the entire footprint as underground when its own tags say so.
 if k=='building':
  try: levels=[float(v) for v in t.get('level','0').split(';')]
  except ValueError: levels=[]
  if layer<0 or t.get('location')=='underground' or t.get('tunnel')=='building' or (levels and max(levels)<0):
   k='underground'
 meta=None
 if k=='building':
  import re
  def num(key):
   match=re.match(r'^(\d+(?:\.\d+)?)',t.get(key,''))
   return float(match[1]) if match else 0
  meta=min(600,num('height') or num('building:levels')*3.2 or 9)
  base=num('min_height') or num('building:min_level')*3.2
  if base>=meta and not num('height'):meta=min(600,base+meta)
  meta={'height':meta,'base':base if 0<base<meta else 0,'part':t.get('building:part','no')!='no'}
 elif ids and k in ('major','avenue','street','service','rail','metro'):
  meta=[{key:v for key,v in t.items() if key in ('highway','railway','tunnel','bridge','layer','gauge','lanes','lanes:forward','lanes:backward','width','width:carriageway','junction','oneway','area')},ids]
 lines.append([k,[v for xy in p for v in xy],layer,[[v for xy in ring for v in xy] for ring in holes],meta])
coast=[p for p,t in ways.values() if t.get('natural')=='coastline' and p and None not in p]
for p in join([] if tokyo or third else coast,False):
 if p[0]!=p[-1]:
  print('open coast',p[0],p[-1],len(p))
  if len(p)<100:continue
  # Close the island outside the eastern and southern sample limits.
  p=p+[(114200000,22200000),(114200000,22287000),p[0]]
 lines.append(['land',[v for xy in p for v in xy],0,[]])
from shapely.geometry import Polygon
used=set()
for rel in r.findall('relation'):
 t=tags(rel)
 if t.get('type')!='multipolygon':continue
 groups=[[],[]];ids=[]
 for m in rel.findall('member'):
  i=m.get('ref')
  if m.get('type')=='way' and i in ways and ways[i][0] and None not in ways[i][0]:
   groups[m.get('role')=='inner'].append(ways[i][0])
   if m.get('role')!='inner':ids.append(i)
 outer,inner=([p for p in join(g) if p[0]==p[-1]] for g in groups)
 for p in outer:
  if len(p)<4:continue
  shell=Polygon(p)
  holes=[q for q in inner if len(q)>=4 and shell.covers(Polygon(q).representative_point())]
  # Old-style multipolygons may carry building tags on the outer ways.
  outline=[i for i in ids if ways[i][0][0] in p and ways[i][0][-1] in p]
  tags_here=t
  if not ('building' in t or 'building:part' in t):
   parent=next((ways[i][1] for i in outline if ways[i][1].get('building') or ways[i][1].get('building:part')),None)
   if parent: tags_here={**parent,**t}
  feature(p,tags_here,holes)
  if tags_here.get('building') or tags_here.get('building:part'):
   used.update(i for i in outline if ways[i][1].get('building') or ways[i][1].get('building:part'))
refs={e.get("id"):[a.get("ref") for a in e.findall("nd")] for e in r.findall("way")}
for i,(p,t) in ways.items():
 if i not in used:feature(p,t,ids=refs[i])
names.sort(key=lambda a:a[3])
# Store only actual relation members. Never interpolate across missing ways.
node_tags={n.get('id'):tags(n) for n in r.findall('node') if len(n)}
routes=[];tracks={};stops={}
def center(ps):
 ps=[p for p in ps if p]
 if len(ps)>2 and ps[0]==ps[-1]:ps=ps[:-1]
 if ps:return [round(sum(v)/len(ps)) for v in zip(*ps)]
def addstation(k,i,p,t):
 if not p:return
 rw=t.get('railway')
 if rw not in ('station','tram_stop','halt') and not(t.get('public_transport')=='station' and any(t.get(m)=='yes' for m in ('train','tram','monorail','subway','light_rail'))):return
 kind=t.get('station')
 mode='monorail' if kind=='monorail' or t.get('monorail')=='yes' else 'tram' if rw=='tram_stop' or kind in ('tram','light_rail') or t.get('tram')=='yes' or t.get('light_rail')=='yes' else 'subway' if kind=='subway' or t.get('subway')=='yes' else 'train'
 key=k+i
 name=t.get('name:zh') or t.get('name') or t.get('ref','')
 stops[key]=dict(id=key,p=p,name=name,mode=mode,ref=t.get('ref',''),routes=[],terminals=[])
for i,t in node_tags.items():addstation('n',i,nodes.get(i),t)
for i,(ps,t) in ways.items():
 if t.get('railway') in ('station','tram_stop','halt') or t.get('public_transport')=='station':addstation('w',i,center(ps),t)
for e in r.findall('relation'):
 t=tags(e)
 if t.get('type')=='multipolygon' and e.get('action')!='delete':
  addstation('r',e.get('id'),center([p for m in e.findall('member') if m.get('role')!='inner' and m.get('type')=='way' for p in ways.get(m.get('ref'),([],{}))[0]]),t)
def dist(a,b):return sum((x-y)**2 for x,y in zip(a,b))
def attach(stop,rid,end):
 if rid not in stop['routes']:stop['routes'].append(rid)
 if end and rid not in stop['terminals']:stop['terminals'].append(rid)
 if routes[rid]['mode']=='monorail':stop['mode']='monorail'

for rel in r.findall('relation'):
 t=tags(rel);mode=t.get('route')
 if t.get('type')!='route' or mode not in ('subway','tram','light_rail','train','funicular','monorail') or rel.get('action')=='delete':continue
 name=t.get('name:zh') or t.get('name','').split(' ')[0] or t.get('ref',mode)
 color=t.get('colour') or t.get('color') or '#218abb'
 if tokyo or third:name=t.get('name','').split(' :')[0].split(' (')[0].split(':')[0] or name
 key=(mode,name,color)
 route=next((a for a in routes if (a['mode'],a['name'],a['color'])==key),None)
 members=rel.findall('member')
 ids=[m.get('ref') for m in members if m.get('type')=='way' and m.get('role','') in ('','forward','backward','route') and m.get('ref') in ways and ways[m.get('ref')][1].get('railway') in ('rail','subway','tram','light_rail','monorail','funicular','narrow_gauge') and ways[m.get('ref')][1].get('area')!='yes' and None not in ways[m.get('ref')][0]]
 if not ids:continue
 if route is None:
  route=dict(mode=mode,name=name,color=color,ref=t.get('ref',''),relations=[])
  routes.append(route)
 rid=routes.index(route);route['relations'].append(rel.get('id'))
 for i in ids:
  item=tracks.setdefault(i,dict(p=[v for xy in ways[i][0] for v in xy],routes=[]))
  if rid not in item['routes']:item['routes'].append(rid)
 # Station identity comes only from source objects. Route members annotate existing objects.
 order=[]
 for m in members:
  i=m.get('ref');k=m.get('type')[0]+i;role=m.get('role','')
  if role.startswith('stop') or role=='station' or (role=='' and k in stops):order.append(k)
 ends=set()
 if len(order)>1 and order[0]!=order[-1] and t.get('roundtrip')!='yes' and not(t.get('from') and t.get('from')==t.get('to')):ends={order[0],order[-1]}
 for k in order:
  if k in stops:attach(stops[k],rid,k in ends);continue
  if k[0]!='n' or k[1:] not in nodes:continue
  nt=node_tags.get(k[1:],{});point=nodes[k[1:]]
  titles={nt.get('name:zh'),nt.get('name'),nt.get('name','').split(' ')[0]}
  options=[v for v in stops.values() if v['name'] and v['name'] in titles and dist(v['p'],point)<3500**2]
  if options:attach(min(options,key=lambda v:(v['mode']!=mode,dist(v['p'],point))),rid,k in ends)
 for i in ids:
  for n in refs[i]:
   if 'n'+n in stops:attach(stops['n'+n],rid,False)
from collections import Counter
print(Counter(a['mode'] for a in stops.values()))
for stop in stops.values():
 if stop['name']:names.append([stop['name'],*stop['p'],1,''])
print(len(routes),len(tracks),len(stops))
# Follow linked underground pedestrian edges only. An entrance alone does not define a polygon.
from collections import defaultdict,deque
exits=[];edges=defaultdict(list);queue=deque()
for i,t in node_tags.items():
 if i not in nodes or not inside(nodes[i]) or t.get('railway')!='subway_entrance':continue
 exits.append([*nodes[i],t.get('ref') or t.get('local_ref') or '出'])
 queue.append((i,0))
for i,(p,t) in ways.items():
 if t.get('highway') not in ('footway','steps','pedestrian','path','corridor') or None in p:continue
 if not (t.get('location')=='underground' or t.get('layer','').startswith('-') or t.get('level','').startswith('-') or t.get('tunnel') in ('yes','passage')):continue
 for n in refs[i]:edges[n].append(i)
walks=set()
while queue:
 n,depth=queue.popleft()
 if depth>=8:continue
 for i in edges[n]:
  if i in walks:continue
  walks.add(i)
  queue.extend((j,depth+1) for j in refs[i])
for i in sorted(walks):
 lines.append(['stationWalk',[v for xy in ways[i][0] for v in xy],0,[]])
print('station areas, walks, exits:',sum(l[0]=='stationArea' for l in lines),len(walks),len(exits))
print('POIs',len(pois))
network=dict(pois=pois,third=third,tokyo=tokyo,exits=exits,routes=routes,tracks=list(tracks.values()),stops=list(stops.values()))
Path('third.js' if third else 'tokyo.js' if tokyo else 'west.js').write_text('window.west='+json.dumps([lines,names,signals,network],ensure_ascii=False,separators=(',',':'))+';',encoding='utf8')

