"""Viewport packets for linear/area platforms."""
import json
from pathlib import Path
from collections import defaultdict
from shapely.geometry import LineString,Polygon
from shapely.ops import polygonize,unary_union
from partition import cells
QUERY='(wr(area.a)[railway=platform];wr(area.a)[public_transport=platform];wr(area.a)[highway=platform];);out geom;'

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
        if not any(tags.get(k)=='platform' for k in ('railway','public_transport','highway')):continue
        if e['type']=='relation':
            parts=polygons(e)
        else:
            pts=[(p['lon'],p['lat']) for p in e.get('geometry',[]) if p]
            if len(pts)<2:continue
            if len(pts)>=4 and pts[0]==pts[-1] and tags.get('area')!='no':parts=[Polygon(pts)]
            else:parts=[LineString(pts)]
        for i,part in enumerate(parts):
            linear=part.geom_type=='LineString'
            def encode(line):return [round(v*1e6) for xy in line.coords for v in xy]
            rings=[encode(part)] if linear else [encode(part.exterior),*map(encode,part.interiors)]
            row=[e['type'][0]+str(e['id'])+'-'+str(i),'line' if linear else 'platform',0,0,rings]
            for cell in cells(rings[0]):packets[cell].append(row)
    return {'facilities/'+k+'.json':json.dumps(v,separators=(',',':')).encode() for k,v in sorted(packets.items())}

def manifest(files):
    return 'const facilityCells=new Set('+json.dumps([Path(k).stem for k in files if k.startswith('facilities/')],separators=(',',':'))+')'
