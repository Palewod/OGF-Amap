"""Build a candidate in isolation. No published files change until all checks pass."""
from pathlib import Path
import gzip, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time
import xml.etree.ElementTree as ET
from urllib.parse import urlencode
from partition import partition
import logos, facilities, ferries

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
LIVE = ROOT / 'huaxia'
API = 'https://overpass.opengeofiction.net/api/interpreter'
AREA = 'area(3600028652)->.a;'
def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def read(path):
    return json.loads(Path(path).read_bytes())

def query(name, body, xml=False, allow_empty=False):
    print('Fetching',name,flush=True)
    path = Path(name)
    fmt = 'xml' if xml else 'json'
    url = API+'?'+urlencode({'data':f'[out:{fmt}][timeout:300];'+body})
    for attempt in range(3):
        try:
            subprocess.run(['curl','-fsSL','-4','--compressed','--connect-timeout','30','--max-time','1800' if xml else '600','--speed-time','90','--speed-limit','100',
                            '-A','OGF-Amap/2 (github.com/Palewod/OGF-Amap)',url,'-o',name],check=True)
            if xml:
                root=ET.parse(path).getroot()
                require(root.tag=='osm' and root.find('remark') is None and root.find('way') is not None,name)
            else:
                data=read(path)
                require(not data.get('remark') and (data['elements'] or allow_empty),data.get('remark') or name)
            time.sleep(2)
            return
        except Exception as err:
            if attempt==2: raise
            print(err,flush=True)
            time.sleep(30*(attempt+1))

def fetch_surfaces():
    query('hx-land.json',AREA+'wr(area.a)[landuse]->.l;(wr.l[name];wr.l["name:zh"];wr.l["name:zh-Hans"];);out geom qt;')
    query('hx-surfaces.json',AREA+'(wr(area.a)[natural~"^(scrub|heath)$"];wr(area.a)[landuse~"^(orchard|vineyard)$"];wr(area.a)[leisure~"^(track|pitch)$"];wr(area.a)[aeroway~"^(runway|taxiway|apron|helipad)$"];);out geom;')

def fetch():
    query('huaxia-boundary.json','rel(28652);out geom;')
    query('hx-cities.json',AREA+'node(area.a)[place=city];out;')
    query('hx-sites.json',AREA+'(nw(area.a)[railway~"^(station|halt|tram_stop|subway_entrance)$"];nw(area.a)[public_transport=station];node(area.a)[highway=bus_stop];);out geom;')
    query('hx-station.json',AREA+'(rel(area.a)[railway=station];rel(area.a)[public_transport=station];);out center;')
    modes='subway|tram|light_rail|monorail|train|bus|ferry'
    rels='rel(area.a)[type=route][route~"^('+modes+')$"];'
    for key,kind in [('urban','subway|tram|light_rail|monorail'),('train','train'),('bus','bus|ferry')]:
        query('hx-'+key+'.json',AREA+'(rel(area.a)[type=route][route~"^('+kind+')$"];rel(area.a)[type=route_master][route_master~"^('+kind+')$"];);out geom;')
    query('hx-members.json',AREA+rels+'node(r);out;')
    query('hx-closed.json',AREA+rels+'way(r)(if:is_closed());out tags;')
    query('hx-facilities.json',AREA+facilities.QUERY)
    query('hx-rail-operators.json',AREA+'(rel(area.a)[type=route][route=railway];rel(area.a)[type=route_master][route_master=railway];);out body;',allow_empty=True)
    query('hx-logos.json',AREA+logos.query_body(),allow_empty=True)
    query('hx-ferries.json',AREA+ferries.QUERY,allow_empty=True)
    fetch_surfaces()
    areas=read(TOOLS/'areas.json')
    # Combine adjacent windows in one Overpass set, deduplicating ways and nodes.
    parts=''.join('nw('+','.join(map(str,box))+');' for box in areas)
    query('测试用地图3.osm','('+parts+');(._;rel(bw)[type~"^(multipolygon|building)$"];);(._;>;);out body qt;',True)

def build():
    if Path('hx-surfaces.json').exists():
        subprocess.run([sys.executable,str(TOOLS/'hx-build.py'),'surfaces'],check=True)
    for script,args in [('build',['测试用地图3.osm']),('hx-build',[]),('hx-build',['poi']),('hx-network',[])]:
        subprocess.run([sys.executable,str(TOOLS/(script+'.py')),*args],check=True)

def unpack(folder,key):
    return json.loads(gzip.decompress((folder/(key+'.bin')).read_bytes()))

def publish(out):
    new=unpack(out,'network')
    old=unpack(LIVE,'network')
    for key in ('tracks','stops','routes'):
        require(len(new[key])>=.90*len(old[key]),key+' count dropped')
    for key in ('tracks','stops'):
        for item in new[key]:
            require(all(0<=i<len(new['routes']) for i in item['routes']),'invalid route')
    for key in ('stations','search'):
        a,b=unpack(out,key),unpack(LIVE,key)
        if key=='stations': a,b=a['features'],b['features']
        require(len(a)>=.9*len(b),key+' count dropped')
    lengths={}
    files={p.name:p.read_bytes() for p in out.glob('*.bin')}
    for key in ('hx','hx-poi','hx-detail','hx-surfaces'):
        if key=='hx-surfaces' and not Path('hx-surfaces.json').exists():continue
        raw=(out/(key+'.pmtiles')).read_bytes()
        lengths[key]=len(raw)
        prev=sum(p.stat().st_size for p in LIVE.glob(key+'-*.bin') if re.fullmatch(key+r'-\d+.bin',p.name))
        require(raw.startswith(b'PMTiles') and len(raw)>.75*prev,key+' archive incomplete')
        for i in range(0,len(raw),131072):
            files[f'{key}-{i//131072}.bin']=raw[i:i+131072]
    files.update(partition(out))
    if Path('hx-ferries.json').exists():
        files.update(ferries.build(read('hx-ferries.json')['elements']))
    if Path('hx-logos.json').exists():
        relations=[]
        for name in ('hx-train','hx-urban','hx-bus'):
            for e in read(name+'.json')['elements']:
                for member in e.get('members',[]):member.pop('geometry',None)
                relations.append(e)
        relations.extend(read('hx-rail-operators.json')['elements'])
        files.update(facilities.build(read('hx-facilities.json')['elements']))
        files.update(logos.build_logos((e for name in ('hx-sites','hx-station','hx-logos') for e in read(name+'.json')['elements']),relations))
    version=hashlib.sha256(b''.join(files[k] for k in sorted(files))).hexdigest()[:16]
    for name,data in files.items():
        (LIVE/name).parent.mkdir(exist_ok=True)
        (LIVE/name).write_bytes(data)
    legacy="const dataVersion=" not in (ROOT/'index.html').read_text('utf8')
    for p in [ROOT/'index.html',LIVE/'index.html']+([LIVE/'app.js'] if legacy else []):
        s=p.read_text('utf8')
        if p.suffix=='.html':
            s,n=re.subn(r'Object.entries\(\{"hx":[^}]+\}\)', 'Object.entries('+json.dumps(lengths,separators=(',',':'))+')',s)
            require(n==1,'missing archive manifest')
            if Path('hx-logos.json').exists():
                s,n=re.subn(r'const logoCells=new Set\(\[[^\]]*\]\)',logos.manifest(files),s)
                require(n==1,'missing logo manifest')
                s,n=re.subn(r'const facilityCells=new Set\(\[[^\]]*\]\)',facilities.manifest(files),s)
                require(n==1,'missing facility manifest')
                districts=sorted(k[14:-5] for k in files if k.startswith('transit/water-'))
                s,n=re.subn(r'const waterCells=new Set\(\[[^\]]*\]\)', 'const waterCells=new Set('+json.dumps(districts,separators=(',',':'))+')',s)
                require(n==1,'missing ferry manifest')
        s,n=re.subn(r"(\.bin\?v=|const dataVersion='|app\.js\?v=)[\w-]+",lambda m:m[1]+version,s)
        require(n==(1 if p.suffix=='.js' else 2),'missing cache key')
        p.write_text(s,'utf8')
    print('Validated',version,lengths)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        try:
            os.chdir(tmp)
            if len(sys.argv)==1:
                fetch()
            else:
                source=Path(sys.argv[1]).resolve()
                for name in ['huaxia-boundary','hx-cities','hx-sites','hx-station','hx-members','hx-closed','hx-urban','hx-train','hx-bus']:
                    shutil.copy(source/(name+'.json'),'.')
                for layer in ('hx-surfaces.json','hx-land.json'):
                    if (source/layer).exists():shutil.copy(source/layer,'.')
                shutil.copy(source/'测试用地图/测试用地图3.osm','.')
            build()
            if len(sys.argv)==1:
                publish(Path('huaxia'))
                subprocess.run(['node',str(TOOLS/'custom.cjs')],check=True)
            else:
                ROOT=Path(tmp)/'preview'
                (ROOT/'huaxia').mkdir(parents=True)
                for f in ['index.html','huaxia/index.html','huaxia/app.js']:
                    shutil.copy(LIVE.parent/f,ROOT/f)
                source_live=LIVE
                for f in LIVE.glob('*.bin'): shutil.copy(f,ROOT/'huaxia')
                LIVE=ROOT/'huaxia'
                publish(Path('huaxia'))
                ROOT=source_live.parent
                print('Local rehearsal only')
        finally:
            os.chdir(ROOT)



