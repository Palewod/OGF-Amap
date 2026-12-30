"""Viewport packets for transport buildings and linear/area platforms."""
import json,re
from pathlib import Path
from collections import defaultdict
from shapely.geometry import LineString,Polygon
from shapely.ops import polygonize,unary_union
from partition import cells
QUERY='(wr(area.a)[railway=platform];wr(area.a)[public_transport=platform];wr(area.a)[highway=platform];wr(area.a)[building~"^(train_station|transportation|station|bus_station)$"];wr(area.a)[building][railway=station];wr(area.a)[building][public_transport=station];);out geom;'

def polygons(e):
    def shapes(role):
        lines=[LineString([(p['lon'],p['lat']) for p in m['geometry']])
               for m in e.get('members',[]) if (m.get('role') or 'outer')==role and len(m.get('geometry',[]))>=2]
        return unary_union(list(polygonize(lines)))
    result=shapes('outer').difference(shapes('inner'))
    return [p for p in getattr(result,'geoms',[result]) if p.geom_type=='Polygon' and not p.is_empty]

def build(elements):
    packets=defaultdict(list)
    for e in elements:
        tags=e['tags']
        def number(k):
            m=re.match(r'^-?[0-9]+(?:\.[0-9]+)?',tags.get(k,''))
            return float(m[0]) if m else 0
        platform='platform' in [tags.get(k) for k in ('railway','public_transport','highway')]
        underground=number('layer')<0 or number('level')<0 or tags.get('location')=='underground'
        height=0
        base=0
        if not platform and not underground:
            if tags.get('building','no')=='no':continue
            height=min(600,number('height') or 3.2*number('building:levels') or 9)
            base=max(0,number('min_height') or 3.2*number('building:min_level'))
            if height<=base:base=0
        if e['type']=='relation':
            parts=polygons(e)
        else:
            pts=[(p['lon'],p['lat']) for p in e.get('geometry',[]) if p]
            if len(pts)<2:continue
            if len(pts)>=4 and pts[0]==pts[-1] and tags.get('area')!='no':parts=[Polygon(pts)]
            elif platform:parts=[LineString(pts)]
            else:continue
        for i,part in enumerate(parts):
            linear=part.geom_type=='LineString'
            def encode(line):return [round(v*1e6) for xy in line.coords for v in xy]
            rings=[encode(part)] if linear else [encode(part.exterior),*map(encode,part.interiors)]
            row=[e['type'][0]+str(e['id'])+'-'+str(i),'line' if linear else 'hall' if height else 'platform',round(height,2),base,rings]
            for cell in cells(rings[0]):packets[cell].append(row)
    return {'facilities/'+k+'.json':json.dumps(v,separators=(',',':')).encode() for k,v in sorted(packets.items())}

def manifest(files):
    return 'const facilityCells=new Set('+json.dumps([Path(k).stem for k in files if k.startswith('facilities/')],separators=(',',':'))+')'
