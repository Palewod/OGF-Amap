"""Publish only the surface archive, preserving the other archive lengths."""
from pathlib import Path
import re,hashlib,json
folder=Path('huaxia')
raw=(folder/'hx-surfaces.pmtiles').read_bytes()
assert raw.startswith(b'PMTiles')
for p in (Path('index.html'),folder/'index.html'):
    text=p.read_text('utf8')
    manifest=re.search(r'Object.entries\((\{"hx":[^}]+\})\)',text)[1]
    lengths=json.loads(manifest)
    assert len(raw)>.75*lengths.get('hx-surfaces',0)
    lengths['hx-surfaces']=len(raw)
    text=text.replace(manifest,json.dumps(lengths,separators=(',',':')))
    version=hashlib.sha256(raw).hexdigest()[:12]
    text=re.sub(r"(const dataVersion='[a-z0-9]+)(?:-s[0-9a-f]+)?'",lambda m:m[1]+'-s'+version+"'",text)
    p.write_text(text,'utf8')
for i in range(0,len(raw),131072):
    (folder/f'hx-surfaces-{i//131072}.bin').write_bytes(raw[i:i+131072])
