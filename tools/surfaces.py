"""Build land cover, sports facilities and airfields in a separate tile pyramid."""
import json
from pathlib import Path
import shapely as sh
from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize

TAGS={'natural':('scrub','heath'),'landuse':('orchard','vineyard'),
      'leisure':('pitch','track'),'aeroway':('runway','taxiway','apron','helipad')}

def rings(parts):
    return list(polygonize(parts))

def build_surfaces(pack,xy,hx):
    elements=json.loads(Path('hx-surfaces.json').read_bytes())['elements']
    rows=[]
    def line(e):
        pts=e.get('geometry',[])
        if len(pts)>1 and all(pts):
            return LineString([xy(p['lon'],p['lat']) for p in pts])
    for e in elements:
        tags=e.get('tags',{})
        kind=next((tags[k] for k,values in TAGS.items() if tags.get(k) in values),None)
        if not kind:continue
        if e['type']=='relation':
            if tags.get('type')!='multipolygon':continue
            outer,inner=[],[]
            for m in e['members']:
                path=line(m)
                if path is not None:(inner if m['role']=='inner' else outer).append(path)
            g=sh.union_all(rings(outer)).difference(sh.union_all(rings(inner)))
        else:
            g=line(e)
            if g is None:continue
            if g.is_closed and len(g.coords)>=4 and tags.get('area')!='no' and (
                kind not in ('track','taxiway','runway') or tags.get('area')=='yes'):
                g=Polygon(g)
        if g.is_empty:continue
        if not g.is_valid:
            fixed=sh.make_valid(g)
            g=sh.union_all([p for p in sh.get_parts(fixed) if sh.get_dimensions(p)==2])
        if g.is_empty or not hx.intersects(g):continue
        area=sh.get_dimensions(g)==2
        if not area and kind not in ('track','runway','taxiway'):continue
        zoom=10 if kind in ('runway','apron','scrub','heath','orchard','vineyard') else 11 if kind=='taxiway' else 13
        rows.append(('surface' if area else 'axis',g,{'kind':kind},zoom))
    assert rows
    pack('hx-surfaces',rows,10,14)
