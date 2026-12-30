"""Run from OGF-Amap with shapely, mapbox-vector-tile and pmtiles."""
from pathlib import Path
import sys,json,gzip,math,collections
sys.path.insert(0,'.hxlibs')
from shapely.geometry import Point,LineString,Polygon,box
from shapely.ops import polygonize
from shapely.prepared import prep
import shapely as sh
import mapbox_vector_tile as mvt
from pmtiles.writer import Writer
from pmtiles.tile import Compression,TileType,zxy_to_tileid
out=Path('huaxia')
out.mkdir(exist_ok=True)
def xy(lon,lat):
 return ((lon+180)/360,.5+math.asinh(math.tan(math.radians(lat)))/(2*math.pi))
def coords(g):return [xy(p['lon'],p['lat']) for p in g]
rel=json.loads(Path('huaxia-boundary.json').read_bytes())['elements'][0]
assert rel['id']==28652 and rel['tags']['countrycode']=='HX'
edges=[LineString(coords(m['geometry'])) for m in rel['members'] if m['role']=='outer']
country=sh.union_all(list(polygonize(edges)))
assert country.is_valid and not country.is_empty and all(country.covers(e) for e in edges)
hx=prep(country)
print('boundary',country.geom_type,sh.get_num_geometries(country),flush=True)
def pack(name,rows,lo,hi):
 fields=collections.defaultdict(dict)
 counts={}
 path=out/(name+'.pmtiles')
 with path.with_suffix('.tmp').open('wb') as f:
  writer=Writer(f)
  for z in range(lo,hi+1):
   n=2**z
   buckets=collections.defaultdict(list)
   for fid,(k,g,props,minzoom) in enumerate(rows,1):
    if z<minzoom:continue
    if z<16 and g.geom_type!='Point':g=g.simplify((.55 if z<12 else .18)/512/n)
    l,b,r,t=g.bounds
    if g.geom_type.endswith('Polygon') and (r-l)*(t-b)*n*n*512**2<.8:continue
    pad=.045 if z>=14 else .012
    for x in range(math.floor(l*n-pad),math.floor(r*n+pad)+1):
     for y in range(math.floor((1-t)*n-pad),math.floor((1-b)*n+pad)+1):
      buckets[x,y].append((fid,k,g,props))
   total=0
   for x,y in sorted(buckets,key=lambda p:zxy_to_tileid(z,*p)):
    l,b=x/n,1-(y+1)/n
    bounds=(l,b,l+1/n,b+1/n)
    margin=(.045 if z>=14 else .012)/n
    tile=box(l-margin,b-margin,l+1/n+margin,b+1/n+margin)
    layers=collections.defaultdict(list)
    for fid,k,g,props in buckets[x,y]:
     part=g if tile.covers(g) else g.intersection(tile)
     if part.is_empty:continue
     if part.geom_type=='GeometryCollection':
      part=sh.union_all([p for p in part.geoms if sh.get_dimensions(p)==sh.get_dimensions(g)])
     if part.is_empty or sh.get_dimensions(part)!=sh.get_dimensions(g):continue
     attrs=props
     if '_nodes' in props:
      attrs={key:v for key,v in props.items() if key!='_nodes'}
      if z>=16:
       # Keep node identities after clipping; synthetic cut points are null.
       pieces=part.geoms if part.geom_type=='MultiLineString' else [part]
       refs=[]
       for line in pieces:
        for a,c in line.coords:
         i=props['_nodes'].get((a,c))
         if i:refs.append([round(a*2**30),round((1-c)*2**30),i])
       attrs['refs']=json.dumps(refs,separators=(',',':'))
     for key,v in attrs.items():fields[k][key]='Number' if isinstance(v,(int,float)) else 'String'
     layers[k].append(dict(id=fid,geometry=part,properties=attrs))
    if not layers:continue
    payload=mvt.encode([dict(name=k,features=v) for k,v in layers.items()],default_options={'quantize_bounds':bounds,'extents':16384,'on_invalid_geometry':mvt.encoder.on_invalid_geometry_make_valid})
    if not payload:continue
    writer.write_tile(zxy_to_tileid(z,x,y),gzip.compress(payload,5,mtime=0))
    total+=1
   counts[z]=total
   print(name,z,total,flush=True)
  l,b,r,t=sh.total_bounds([r[1] for r in rows])
  lat=lambda y: math.degrees(math.atan(math.sinh((y-.5)*2*math.pi)))
  writer.finalize(dict(tile_type=TileType.MVT,tile_compression=Compression.GZIP,
    min_lon_e7=int((360*l-180)*1e7),min_lat_e7=int(lat(b)*1e7),max_lon_e7=int((360*r-180)*1e7),max_lat_e7=int(lat(t)*1e7),
    center_lon_e7=1418905900,center_lat_e7=241174400,center_zoom=17 if hi==16 else 5),
    dict(name=name,attribution='© OpenGeofiction contributors · ODbL',vector_layers=[dict(id=k,fields=v) for k,v in fields.items()]))
 path.with_suffix('.tmp').replace(path)
 summary=dict(tiles=counts,bytes=path.stat().st_size,features=collections.Counter(r[0] for r in rows))
 path.with_suffix('.json').write_text(json.dumps(summary,indent=2))
 print(summary,flush=True)

if 'surfaces' in sys.argv:
 from surfaces import build_surfaces
 build_surfaces(pack,xy,hx)
 sys.exit()

if 'detail' not in sys.argv and 'poi' not in sys.argv:
 rows=[('territory',p,{'name':'华夏共和国'},0) for p in sh.get_parts(country)]
 source=Path('hx-overview.json') if Path('hx-overview.json').exists() else Path('hx-cities.json')
 if source.exists():
  d=json.loads(source.read_bytes())
  assert not d.get('remark')
  for el in d['elements']:
   t=el['tags']
   if el['type']=='node':
    if t.get('place')!='city':continue
    p=Point(xy(el['lon'],el['lat']))
    if hx.covers(p):
     label=t.get('name:zh',t.get('name',''))
     level=t.get('capital') or t.get('admin_level','')
     level=2 if level=='yes' else int(level) if level.isdigit() else 9
     text=t.get('population','').replace(',','').replace(' ','')
     pop=min(int(text),2147483647) if text.isdecimal() else 0
     rank=0 if level<=3 else 1 if level<=5 else 2 if level<=6 else 3
     # Let high-population centres enter earlier, using the same rules nationwide.
     show=3 if rank<=1 or pop>=2000000 else 4 if rank==2 or pop>=500000 else 6
     rows.append(('cities',p,{'name':label,'kind':t['place'],'rank':rank,'population':pop,'level':level},show))
   else:
    g=LineString(coords(el['geometry']))
    # Keep intersecting ways whole.
    if hx.intersects(g) and not g.is_empty and g.geom_type in ('LineString','MultiLineString'):rows.append(('highways',g,{'kind':t['highway']},6))
 pack('hx',rows,0,10)
if 'overview' in sys.argv:sys.exit()
ways,places,signals,network=json.loads(Path('third.js').read_text(encoding='utf8').strip()[12:-1])
if 'poi' in sys.argv:
 exec(Path(__file__).with_name('hx-poi.py').read_text(encoding='utf-8-sig'));sys.exit()
rows=[]
def pairs(p):return [xy(x/1e6,y/1e6) for x,y in zip(p[::2],p[1::2])]
seen=set()
for k,p,layer,holes,*rest in ways:
 if not 139e6<p[0]<168e6 or not 2e6<p[1]<38e6:continue
 pts=pairs(p)
 meta=rest[0] if rest else None
 props={'kind':k,'layer':layer}
 if k in ('water','park','block','building','underground','stationArea'):
  if len(pts)<4:continue
  g=Polygon(pts,[pairs(h) for h in holes if len(h)>=8])
  if not g.is_valid:
   geom=sh.make_valid(g)
   g=sh.union_all([v for v in sh.get_parts(geom) if sh.get_dimensions(v)==2])
  name='areas'
  z=14 if k in ('building','underground','stationArea') else 11
  if k=='building':
   props.update(meta if isinstance(meta,dict) else {'height':meta or 9})
 else:
  g=LineString(pts)
  name='transportation'
  z={'major':11,'avenue':11,'street':12,'service':14,'path':15}.get(k,11)
  if isinstance(meta,list):
   tags,ids=meta
   props.update(tags)
   props['class']=tags.get('highway','rail')
   props['_nodes']=dict(zip(pts,ids))
   for a,i in zip(pts,ids):
    if i in signals and i not in seen and hx.covers(Point(a)):
     rows.append(('signals',Point(a),{'node':i,**signals[i]['tags']},16));seen.add(i)
 if g.is_empty or not hx.intersects(g):continue
 # Keep intersecting ways whole.
 if not g.is_empty:rows.append((name,g,props,z))
# Keep towers, elevated walkways and courtyards visible over shared outlines.
parts=[g for _,g,props,_ in rows if props.get('part')]
if parts:
 tree=sh.STRtree(parts)
 for i,(layer,g,props,z) in enumerate(rows):
  if props.get('kind')!='building' or props.get('part'):continue
  inside=[parts[j] for j in tree.query(g,predicate='intersects') if g.covers(parts[j].representative_point())]
  if inside:rows[i]=(layer,g.difference(sh.union_all(inside)),props,z)
 rows=[row for row in rows if not row[1].is_empty]
 print('Building parts',len(parts),flush=True)
for text,x,y,rank,*_ in places:
 if rank>4 or y<2e6:continue
 g=Point(xy(x/1e6,y/1e6))
 if hx.covers(g):rows.append(('labels',g,{'name':text,'rank':rank},12 if rank<2 else 15))
print(collections.Counter(r[0] for r in rows),flush=True)
pack('hx-detail',rows,11,16)




