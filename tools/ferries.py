"""Small, independently loadable ferry districts. Coordinates are microdegrees."""
import json
import re
from collections import defaultdict

QUERY = 'rel(area.a)[type=route][route=ferry]->.f;.f out body;(way(r.f);way(area.a)[route=ferry];);out geom;(node(r.f);nwr(area.a)[amenity=ferry_terminal];nwr(area.a)[ferry=yes][public_transport];);out center;rel(area.a)[type=route_master][route_master=ferry];out body;'
STEP = 2_000_000

def build(rows):
    cells = defaultdict(lambda: [[], []])
    masters = {}
    for obj in rows:
        tags = obj.get('tags', {})
        if tags.get('route_master') == 'ferry':
            for m in obj['members']:
                if m['type'] == 'relation':
                    masters[m['ref']] = tags
    inks = defaultdict(list)
    for obj in rows:
        if obj['type'] != 'relation' or obj.get('tags', {}).get('route') != 'ferry':
            continue
        color = ''
        for tags in (obj['tags'], masters.get(obj['id'], {})):
            color = (tags.get('colour') or tags.get('color') or '').strip()
            if color:
                break
        if re.fullmatch('[a-fA-F0-9]{6}', color):
            color = '#' + color
        for m in obj['members']:
            if m['type'] == 'way' and not m.get('role','').startswith(('platform','stop','station')):
                colors = inks[m['ref']]
                if color and color not in colors:
                    colors.append(color)
    def district(x,y):
        return cells[f'{x//STEP}_{y//STEP}']
    def point(p):
        return round(p['lon']*1e6), round(p['lat']*1e6)
    pins = {}
    for obj in rows:
        tags = obj.get('tags', {})
        ident = obj['id']
        if obj['type'] == 'way' and 'geometry' in obj and (ident in inks or tags.get('route') == 'ferry'):
            coords = obj['geometry']
            if not all(coords):
                continue
            for j in range(0,len(coords)-1,96):
                pts = [point(p) for p in coords[j:j+97]]
                xs,ys = zip(*pts)
                row = [f'w{ident}/{j}',[v for pair in pts for v in pair],inks[ident]]
                for x in range(min(xs)//STEP,max(xs)//STEP+1):
                    for y in range(min(ys)//STEP,max(ys)//STEP+1):
                        cells[f'{x}_{y}'][0].append(row)
        elif 'center' in obj or 'lat' in obj:
            name = (tags.get('name:zh') or tags.get('name') or '').strip()
            if name and (tags.get('amenity')=='ferry_terminal' or tags.get('public_transport') or tags.get('ferry')=='yes'):
                pins[obj['type'][0]+str(ident)] = (*point(obj.get('center',obj)),name)
    for key,(x,y,name) in pins.items():
        district(x,y)[1].append([key,x,y,name])
    return {f'transit/water-{k}.json':json.dumps(v,separators=(',',':'),ensure_ascii=False).encode() for k,v in cells.items()}
