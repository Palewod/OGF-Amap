"""Match station footprints to the published detail archive once per build."""
from collections import defaultdict
from pathlib import Path
import gzip,json,math
import mapbox_vector_tile as mvt
from pmtiles.reader import Reader
from shapely.geometry import Polygon,shape,box
from shapely import make_valid

def match(files,archive):
    reader=Reader(lambda off,n:archive[off:off+n])
    tiles=defaultdict(list)
    n=1<<16
    def xy(x,y):
        return ((x/1e6+180)*n/360,(1-math.asinh(math.tan(math.radians(y/1e6)))/math.pi)*n/2)
    for path,blob in files.items():
        if not path.startswith('facilities/'):continue
        for ident,kind,h,base,rings in json.loads(blob):
            if kind!='hall':continue
            rings=[[xy(x,y) for x,y in zip(r[::2],r[1::2])] for r in rings]
            poly=make_valid(Polygon(rings[0],rings[1:]))
            l,b,r,t=poly.bounds
            for x in range(int(l),int(r)+1):
                for y in range(int(b),int(t)+1):
                    tiles[x,y].append((ident,rings))
    matches=defaultdict(set)
    for (x,y),items in tiles.items():
        raw=reader.get(16,x,y)
        if not raw:continue
        layer=mvt.decode(gzip.decompress(raw),default_options={'y_coord_down':True}).get('areas')
        if not layer:continue
        size=layer['extent']
        clip=box(-.045*size,-.045*size,1.045*size,1.045*size)
        buildings=[(f['id'],make_valid(shape(f['geometry']))) for f in layer['features']
                   if f['properties'].get('kind')=='building' and not f['properties'].get('part')]
        for ident,rings in items:
            local=[[[round((a-x)*size),round((b-y)*size)] for a,b in ring] for ring in rings]
            hall=make_valid(Polygon(local[0],local[1:]))
            part=hall.intersection(clip)
            if part.area<100:continue
            for fid,building in buildings:
                if building.area<.01*part.area or building.area>1.03*part.area:continue
                if not part.intersects(building):continue
                overlap=part.intersection(building).area
                if overlap>=.97*building.area and overlap>=.90*part.area:
                    matches[ident].add(fid)
    return {k:sorted(v) for k,v in sorted(matches.items())}

def manifest(matches):
    return 'const detailHalls='+json.dumps(matches,separators=(',',':'))
