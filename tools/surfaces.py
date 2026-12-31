"""Build land cover, sports facilities and airfields in a separate tile pyramid."""
import json, math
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
    def geometry(e,tags,kind):
        if e['type']=='relation':
            if tags.get('type')!='multipolygon':return
            outer,inner=[],[]
            for m in e['members']:
                path=line(m)
                if path is not None:(inner if m['role']=='inner' else outer).append(path)
            g=sh.union_all(rings(outer)).difference(sh.union_all(rings(inner)))
        else:
            g=line(e)
            if g is None:return
            if g.is_closed and len(g.coords)>=4 and tags.get('area')!='no' and (
                kind not in ('track','taxiway','runway') or tags.get('area')=='yes'):
                g=Polygon(g)
        if g.is_empty:return
        if not g.is_valid:
            fixed=sh.make_valid(g)
            g=sh.union_all([p for p in sh.get_parts(fixed) if sh.get_dimensions(p)==2])
        if g.is_empty or not hx.intersects(g):return
        return g
    for e in elements:
        tags=e.get('tags',{})
        kind=next((tags[k] for k,values in TAGS.items() if tags.get(k) in values),None)
        if not kind:continue
        g=geometry(e,tags,kind)
        if g is None:continue
        area=sh.get_dimensions(g)==2
        if not area and kind not in ('track','runway','taxiway'):continue
        zoom=10 if kind in ('runway','apron','scrub','heath','orchard','vineyard') else 11 if kind=='taxiway' else 13
        rows.append(('surface' if area else 'axis',g,{'kind':kind},zoom))
    assert rows
    # One interior label anchor for the largest component, before tile clipping.
    if Path('hx-land.json').exists():
        named=json.loads(Path('hx-land.json').read_bytes())['elements']
        count=0
        for e in named:
            tags=e.get('tags',{})
            name=(tags.get('name:zh') or tags.get('name:zh-Hans') or tags.get('name') or '').strip()
            if not name or tags.get('area')=='no':continue
            try:
                g=geometry(e,tags,'land')
                if g is None or sh.get_dimensions(g)!=2:continue
                poly=max(sh.get_parts(g),key=lambda part:part.area)
                if not poly.area:continue
                point=poly.representative_point()
            except sh.errors.GEOSException:
                print('Invalid landuse geometry',e['type'],e['id'])
                continue
            if not hx.intersects(point):continue
            # Projected width in pixels determines when a label has room.
            z=max(11,min(18,math.ceil(math.log2(max(55,len(name)*10)/(512*math.sqrt(poly.area))))))
            attrs={'name':name,'z':z}
            if tags.get('landuse') in ('commercial','retail','residential'):
                attrs['zone']=tags['landuse']
            rows.append(('land_names',point,attrs,min(z,14)))
            count+=1
        assert count, 'No land-use labels generated'
        print('Land-use labels',count,flush=True)
    pack('hx-surfaces',rows,10,14)
