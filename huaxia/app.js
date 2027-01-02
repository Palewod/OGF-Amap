let textHidden=false;
const symbolScale=z=>2**((z-16)*.085);
const panel=$('panel'),input=panel.querySelector('input'),menu=$('layerMenu');
let canvasStats={},pending,items=[],iconSize=16,paintPois=()=>{},poiRows=[],searchIndex,toast;
function notify(text,ms=2200){
 clearTimeout(toast);$('notice').textContent=text;$('notice').hidden=false;
 if(ms)toast=setTimeout(()=>$('notice').hidden=true,ms)
}
function rebuild(){
 if(textHidden)return;
 paintPois=poiRenderer({pois:poiRows,stops:network.stops,groups:network.groups,branded:network.branded})
}
// Layout and animation share the label canvas. Only accepted symbols and
// the short-lived exits are retained. No per-feature timers or bitmaps.
const labelFades=new Map(),placedLabels=[],motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const fadeMs=170;
let layoutId=0,paintFrame=0,layoutDirty=false,railFrame=null;

function labels(){
 layoutDirty=true;
 scheduleLabelFrame()
}
function scheduleLabelFrame(){
 if(paintFrame||document.hidden)return;
 paintFrame=requestAnimationFrame(()=>{
  paintFrame=0;
  if(layoutDirty)paintLabels();
  else renderSymbols(false)
 })
}
function resetLabels(){
 if(paintFrame)cancelAnimationFrame(paintFrame);
 paintFrame=0;railFrame=null;
 labelFades.clear();placedLabels.length=0;stationHits.length=0
}
function beginLabels(){
 layoutDirty=false;layoutId++;railFrame=null;placedLabels.length=0
}
// The anchor is geographic. Keep only the placement offset in CSS pixels
// so a retiring name follows its station during pan, pitch and zoom.
function placeSymbol(key,draw,lng,lat,ax,ay,x=ax,y=ay){
 let s=labelFades.get(key);
 if(!s){
  s={draw,progress:0,visible:false};
  labelFades.set(key,s)
 }
 if(s.layout!==layoutId)placedLabels.push(s);
 s.layout=layoutId;s.lng=lng;s.lat=lat;s.dx=x-ax;s.dy=y-ay;s.x=x;s.y=y;
 return s
}
function drawName(g,s){
 g.font=s.font;g.lineWidth=s.outline;g.strokeStyle=s.halo;g.fillStyle=s.color;
 g.strokeText(s.name,s.x,s.y);g.fillText(s.name,s.x,s.y)
}
// Keep the skyline free of annotations. Use the geographic anchor so the
// label and its icon fade together even when collision placement offsets them.
function skylineMix(){return Math.min(1,Math.max(0,(map.getPitch()-60)/25))}
function renderSymbols(layout){
 const g=$('labels').getContext('2d'),now=performance.now(),reduced=motionPreference.matches;
 const width=innerWidth,height=innerHeight;
 g.clearRect(0,0,width,height);
 stationHits.length=0;
 const tilt=skylineMix(),edge=height*tilt*.51;
 if(railFrame){
  strokeTracks(g,railFrame);
  if(tilt>0){
   g.save();
   const fade=g.createLinearGradient(0,height*.43*tilt,0,height*(.43*tilt+.21));
   fade.addColorStop(0,'rgba(0,0,0,'+tilt+')');fade.addColorStop(1,'rgba(0,0,0,'+(.32*tilt)+')');
   g.globalCompositeOperation='destination-out';g.fillStyle=fade;g.fillRect(0,0,width,height);g.restore()
  }
 }
 const topEdge=groundTop(height);
 let animating=false;
 for(const [key,s] of labelFades){
  const show=s.layout===layoutId;
  if(!show&&layout){
   const p=map.project([s.lng,s.lat]);
   s.x=p.x+s.dx;s.y=p.y+s.dy;
   if(s.x < -128||s.y < -40||s.x>width+128||s.y>height+40){
    labelFades.delete(key);continue
   }
  }
  // Advance in the old direction before reversing at the current opacity.
  if(reduced)s.progress=show?1:0;
  else if(s.time!==undefined){
   const step=(now-s.time)/fadeMs;
   s.progress=s.visible?Math.min(1,s.progress+step):Math.max(0,s.progress-step)
  }
  s.time=now;s.visible=show;
  const p=s.progress;
  const depth=tilt&&!selectedRoute?Math.min(1,Math.max(0,(s.y-s.dy-edge)/(height*.10))):1;
  s.alpha=p*p*(3-2*p)*(1-tilt+tilt*depth);
  if(!show&&!p){labelFades.delete(key);continue}
  if(!show||p<1)animating=true;
  if(!show&&s.y>=topEdge){g.globalAlpha=s.alpha;s.draw(g,s)}
 }
 // Exits never reserve collision space or receive taps.
 for(const s of placedLabels){
  if(!s.alpha||s.y<topEdge)continue;
  g.globalAlpha=s.alpha;
  s.draw(g,s);
  if(s.stop&&s.alpha>=.25)stationHit(s.stop,s.x,s.y,s.hitWidth,s.hitHeight)
 }
 g.globalAlpha=1;
 if(animating)scheduleLabelFrame();
 else railFrame=null
}
// Sample visible streets only after the camera settles. Keep short anchor
// pairs instead of retaining feature geometries during the next gesture.
let streetLabels=[],streetDirty=true;
function collectStreets(z){
 if(map.getPitch()>72)return [];
 const result=[],priority={motorway:1,trunk:1,primary:1,secondary:2,tertiary:2,minor:3,service:4};
 const w=innerWidth,h=innerHeight,limit=mobile?48:120;
 function collect(arrow){
  const candidates=[];
  const options=arrow?{layers:['hx-street','hx-avenue','hx-major'],filter:['in','oneway',1,-1]}:{layers:['hx-transportation_name']};
  for(const f of map.queryRenderedFeatures(options)){
   const p=f.properties,rank=priority[p.class],name=arrow?'':p['name:zh']||p.name;
   if(!rank||(!arrow&&(!name||name.length>24))||(rank===4&&z<16))continue;
   const geom=f.geometry;
   const lines=geom.type==='LineString'?[geom.coordinates]:geom.type==='MultiLineString'?geom.coordinates:[];
   let best=null,score=Infinity;
   for(const line of lines){
    let a=map.project(line[0]);
    for(let i=1;i<line.length;i++){
     const b=map.project(line[i]),dx=b.x-a.x,dy=b.y-a.y;
     const len=Math.hypot(dx,dy);
     if(len>=(arrow?30:Math.min(95,12+name.length*9))){
      const t=Math.max(.12,Math.min(.88,((w/2-a.x)*dx+(h/2-a.y)*dy)/(len*len)));
      const x=a.x+t*dx,y=a.y+t*dy;
      const cost=Math.hypot(x-w/2,y-h/2)-Math.min(110,len)*.3;
      if(x>12&&x<w-12&&y>12&&y<h-12&&cost<score){
       score=cost;
       best={a:map.unproject([x,y]),b:map.unproject([x+dx/len*8,y+dy/len*8]),name,rank,
        reversed:arrow&&p.oneway===-1,key:arrow?'arrow/'+(f.id??line[0].join(',')):'street/'+name,score}
      }
     }
     a=b
    }
   }
   if(best)candidates.push(best)
  }
  candidates.sort((a,b)=>a.rank-b.rank||a.score-b.score);
  const keys=new Set();
  for(const q of candidates){
   if(keys.has(q.key))continue;
   result.push(q);keys.add(q.key);
   if(keys.size>=(arrow?limit/2:limit))break
  }
 }
 if(z>=14.5){collect(false);if(z>=15)collect(true)}
 return result
}
function drawStreetText(g,s){
 g.save();g.translate(s.x,s.y);g.rotate(s.angle);
 if(s.name){
  g.font=s.font;g.lineWidth=2.6;g.strokeStyle=s.halo;g.strokeText(s.name,0,0);
  g.fillStyle=s.color;g.fillText(s.name,0,0)
 }else{
  g.fillStyle=s.color;g.beginPath();g.moveTo(-4,-2.6);g.lineTo(4,0);g.lineTo(-4,2.6);g.lineTo(-2,0);g.fill()
 }
 g.restore()
}
function placeStreetText(g,z,dark,boxes,seen,w,h){
 if(z<14.5)return;
 const font='500 '+(z>=17?12:11)+'px '+mapTypeface(false);
 g.font=font;
 const anchors=[];
 for(const q of streetLabels){
  if(q.name?seen.has(q.name):z<15)continue;
  const {x,y}=map.project(q.a);
  if(x<8||y<8||x>w-8||y>h-8)continue;
  const b=map.project(q.b),a=Math.atan2(b.y-y,b.x-x);
  const half=q.name?g.measureText(q.name).width/2:5;
  const rx=Math.abs(Math.cos(a))*half+6,ry=Math.abs(Math.sin(a))*half+6;
  if(x<rx||y<ry||x>w-rx||y>h-ry||boxes.some(([u,v,r])=>Math.abs(x-u)<r+rx&&Math.abs(y-v)<ry+10))continue;
  if(anchors.some(p=>Math.abs(x-p.x)<rx+p.rx+14&&Math.abs(y-p.y)<ry+p.ry+14))continue;
  const s=placeSymbol(q.key,drawStreetText,q.a.lng,q.a.lat,x,y);
  s.angle=a+((q.name?Math.abs(a)>Math.PI/2:q.reversed)?Math.PI:0);
  s.font=font;s.name=q.name;s.halo=dark?'#26354b':'#fdfaf5';
  s.color=q.name?(dark?'#93a5bd':'#554e4b'):(dark?'#899eb8':'#888381');
  anchors.push({x,y,rx,ry})
 }
 if(landNames.length)for(const {x,y,rx,ry} of anchors)boxes.push([x,y,rx,ry])
}

// Keep each badge and name in one collision box and one fade animation.
const zoneGlyphs={
 residential:new Path2D('M2 11L12 2L22 11L20.5 12.6L12 5L3.5 12.6Z M5 12L12 6L19 12V21H5Z M9 13H11.5V15.5H9Z M12.5 13H15V15.5H12.5Z M9 16.5H11.5V19H9Z M12.5 16.5H15V19H12.5Z'),
 commercial:new Path2D('M2 21V9H9V3H21V21Z M4 12H7V14H4Z M4 16H7V18H4Z M11 6H14V9H11Z M16 6H19V9H16Z M11 11H14V14H11Z M16 11H19V14H16Z M11 16H14V19H11Z M16 16H19V19H16Z'),
 retail:new Path2D('M3 8H21L22 21H2Z M7 8V7A5 5 0 0 1 17 7V8H15V7A3 3 0 0 0 9 7V8Z M7 11H9A3 3 0 0 0 15 11H17A5 5 0 0 1 7 11Z')
};
function drawZoneName(g,s){
 g.save();
 g.translate(s.x-s.textWidth/2-2,s.y);
 g.scale(s.size/32,s.size/32);
 g.beginPath();g.arc(0,0,15,0,Math.PI*2);
 g.fillStyle=s.dark?'#383e50':'#fff';g.fill();
 g.strokeStyle=s.dark?'#182130':'#dae0e7';g.lineWidth=2;g.stroke();
 g.translate(-12,-12);g.fillStyle=s.color;g.fill(s.glyph,'evenodd');
 g.restore();
 g.font=s.font;g.lineWidth=s.outline;g.strokeStyle=s.halo;g.fillStyle=s.color;
 const x=s.x+(s.size+4)/2;
 g.strokeText(s.name,x,s.y);g.fillText(s.name,x,s.y)
}
let landNames=[];
function placeLandNames(c,z,dark,boxes,seen,w,h){
 if(!landNames.length||z<11)return;
 const font='500 '+(z>=16?12:11)+'px '+mapTypeface(false);
 c.font=font;
 for(const {name,pos,min,key,zone} of landNames){
  if(z<min||seen.has(name))continue;
  const {x,y}=map.project(pos);
  if(x<0||x>w||y<10||y>h-10)continue;
  const glyph=zone&&zoneGlyphs[zone],size=glyph?poiDiameter(z):0;
  const textWidth=c.measureText(name).width,half=(textWidth+(glyph?size+4:0))/2+5;
  const height=Math.max(10,size/2+1);
  if(x<half||x>w-half||y<height||y>h-height||boxes.some(([a,b,r,ry=11])=>Math.abs(a-x)<r+half&&Math.abs(b-y)<ry+height))continue;
  const s=placeSymbol(key,glyph?drawZoneName:drawName,pos[0],pos[1],x,y);
  s.font=font;s.name=name;s.outline=3;s.halo=dark?'#213044':'#faf8f3';s.color=dark?'#afc2d9':'#626975';
  if(glyph){
   s.glyph=glyph;s.size=size;s.dark=dark;s.textWidth=textWidth;
   s.color=zone==='retail'?(dark?'#ebcb72':'#956612'):(dark?'#bdc7db':'#53637c')
  }
  boxes.push([x,y,half,height]);seen.add(name)
 }
}
let cityLayout=null;
function paintLabels(){
 beginLabels();
 const canvas=$('labels'),d=map.getPixelRatio(),w=innerWidth,h=innerHeight,z=map.getZoom(),dark=theme==='dark';
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
 const c=canvas.getContext('2d');c.setTransform(d,0,0,d,0,0);
 c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=3;c.strokeStyle=dark?'#1d2a40':'#fff';
 const boxes=[],seen=new Set(),used=new Map();
 // Reserve the fixed navigation controls in the label collision grid.
 if(!textHidden)for(const id of ['header','aside','#themes','#north','#layerToggle','footer','.maplibregl-ctrl-attrib','.maplibregl-ctrl-scale']){
  const el=document.querySelector(id);if(!el||el.hidden)continue;
  const rect=el.getBoundingClientRect();
  for(let y=rect.top;y<=rect.bottom+8;y+=14)boxes.push([rect.left+rect.width/2,y,rect.width/2+4])
 }
 const tilt=skylineMix(),labelZoom=z-tilt*2.5;
 const bounds=groundBounds(),l=bounds.getWest()*1e6,r=bounds.getEast()*1e6,b=bounds.getSouth()*1e6,t=bounds.getNorth()*1e6;
 let lastX,lastY,pt;
 const project=(x,y)=>{if(lastX!==x||lastY!==y){lastX=x;lastY=y;pt=map.project([x/1e6,y/1e6])}return pt};
 const X=(x,y)=>project(x,y).x,Y=(x,y)=>project(x,y).y;
 if((selectedRoute?selectedRoute.showRail:transitMode)&&z>=3){
  const tracks=network.tracks.filter(q=>q.box[0]<=r&&q.box[2]>=l&&q.box[1]<=t&&q.box[3]>=b);
  const stops=textHidden||selectedRoute||z<11.5?[]:(labelZoom<splitZoom&&network.groups||network.stops).filter(({mode,p:[x,y]})=>mode!=='bus'&&mode!=='ferry'&&x>=l&&x<=r&&y>=b&&y<=t);
  c.save();drawTransit(c,{...network,tracks,stops},X,Y,w,h,z,dark,boxes,seen,!!selectedRoute,textHidden);c.restore()
 }
 if(textHidden){renderSymbols(true);return}
 if(selectedRoute){
  serviceLabels(c,boxes,w,h,dark);
  renderSymbols(true);return
 }
 if(labelZoom>=16.5&&network.exits?.length)placeExits(c,network.exits,X,Y,w,h,z,boxes);
 if(railFrame?.badges)placeRouteBadges(c,railFrame.badges,boxes);
 paintPois(c,X,Y,w,h,labelZoom,dark,boxes,seen,l,r,b,t,!transitMode,tilt);
 if(tilt>.72&&z>=12){renderSymbols(true);return}
 // City collision decisions are stable for a settled camera. Reproject
 // accepted labels during gestures; rebuild priorities on the next tile batch.
 const compact=z<7,layout=compact&&cityLayout;
 const visible=compact&&!layout?[]:null;
 for(const row of layout||items){
  const [name,pos,rank]=row;
  if(seen.has(name))continue;
  const {x,y}=map.project(pos);if(x<0||x>w||y<17||y>h-12)continue;
  c.font=(rank<2?'600 14px ':'500 12px ')+mapTypeface(false);
  const size=c.measureText(name).width/2+8;
  if(size>120||x<size||w-x<size||boxes.some(([a,b,r])=>Math.abs(x-a)<size+r&&Math.abs(y-b)<(z<7?48:23)))continue;
  if((used.get(name)||[]).some(([a,b])=>Math.hypot(a-x,b-y)<120))continue;
  if(!used.has(name))used.set(name,[]);used.get(name).push([x,y]);boxes.push([x,y,size]);
  if(visible)visible.push(row);
  const s=placeSymbol(row[5],drawName,pos[0],pos[1],x,y);
  s.name=name;s.font=c.font;s.halo=dark?'#1d2a40':'#fff';s.outline=3;
  s.color=dark?(rank<2?'#ebf3ff':'#becfe4'):(rank<2?'#233d56':'#43596b')
 }
 if(visible&&!map.isMoving()&&items.length)cityLayout=visible;
 placeStreetText(c,z,dark,boxes,seen,w,h);
 placeLandNames(c,z,dark,boxes,seen,w,h);
 renderSymbols(true)
}
// Coalesce tile bursts without postponing the first available road frame.
let roadFrame=0, roadTimer=0, nextRoadDraw=0;
function scheduleRoads(immediate){
 if(immediate){clearTimeout(roadTimer);roadTimer=0;nextRoadDraw=0}
 if(roadFrame||roadTimer||map.isMoving()||document.hidden)return;
 if(map.getZoom()<roadZoom||map.getPitch()>65){releaseRoads();return}
 const wait=nextRoadDraw-performance.now();
 if(wait>0){
  roadTimer=setTimeout(()=>{roadTimer=0;scheduleRoads(false)},wait);
  return
 }
 roadFrame=requestAnimationFrame(()=>{
  roadFrame=0;
  if(map.isMoving()||map.getZoom()<roadZoom||map.getPitch()>65||!map.getSource('openmaptiles'))return;
  if(typeof transport==='undefined'){loadRoadRenderer();return}
  drawOnlineRoads();
  nextRoadDraw=performance.now()+80
 })
}
let roadScript;
function loadRoadRenderer(){
 if(roadScript)return;
 roadScript=document.createElement('script');
 roadScript.onload=()=>scheduleRoads(true);
 roadScript.onerror=()=>{roadScript.remove();roadScript=null;notify('道路细节暂不可用，已保留底图')};
 roadScript.src='transport.js?v=m4';document.head.append(roadScript)
}
function refresh(cameraOrStyle=true){
 if(cameraOrStyle)scheduleRoads(true);
 if(pending)return;
 pending=setTimeout(()=>{
 pending=0;
 if(map.isMoving()||textHidden)return;
 const z=map.getZoom(),query=(sourceLayer,s='openmaptiles')=>map.getSource(s)?map.querySourceFeatures(s,{sourceLayer}):[];

 if(streetDirty&&map.getLayer('hx-transportation_name')){
  streetDirty=false;streetLabels=collectStreets(z)
 }
 const unique=new Map(),bounds=groundBounds();
 landNames=[];
 if(z>=11&&hasSurfaces){
  const ids=new Set();
  for(const f of query('land_names','surfaces')){
   const {name,z:min}=f.properties;
   if(!name||z<min||ids.has(f.id))continue;
   const pos=f.geometry.coordinates;
   if(bounds.contains(pos)){
    ids.add(f.id);landNames.push({name,pos,min,zone:f.properties.zone,key:'land/'+f.id})
   }
  }
  landNames.sort((a,b)=>a.min-b.min)
 }
 if(z>=12)for(const f of query('poi','points')){
  const [x,y]=f.geometry.coordinates,{kind,name}=f.properties;
  if(poiStyles[kind]&&z>=poiStyles[kind][0]&&bounds.contains([x,y]))unique.set(f.id,[kind,x*1e6,y*1e6,name]);
 }
 if(z>=12)nationalPoints(unique,query,z,bounds);
 poiRows=[...unique.values()];rebuild();
 const next=[];
 function add(f,city=false){
  const p=f.properties;
  if(!p.name||(!city&&z>=13&&p.rank===1))return;
  const g=f.geometry;
  if(g.type!=='Point'||!bounds.contains(g.coordinates))return;
  const priority=p.rank??(city?3:4);
  const id=f.id??g.coordinates.map(v=>Math.round(v*1e5)).join(',');
  next.push([p.name,g.coordinates,priority,p.population||0,p.level||99,'place/'+f.source+'/'+id+'/'+p.name])
 }
 if(z<13)for(const f of query('cities','country'))add(f,true);
 else for(const f of query('labels'))add(f);
 if(z>=7)for(const f of query('place',nation))add(f);
 cityLayout=null;
 items=next.sort((a,b)=>a[2]-b[2]||b[3]-a[3]||a[4]-b[4]||a[0].localeCompare(b[0]));
 labels()
 },75)
}
const palette={'hx-stations':'#9caee9',...nationalColors,bg:'#e2ecf2',land:'#faf7f1',border:'#9daebb',main:'#edb571',block:'#f7f4ee',park:'#c1e3c6',water:'#a8d5f6',underground:'#bbb6de',stationArea:'#9caee9',stream:'#92c7ee',path:'#c9c6bc',street:'#fff',avenue:'#fff',major:'#fff9e8',rail:'#918d88','building-3d':'#d5d4d4'};
const paints=[];
function registerPaints(){
 for(const layer of map.getStyle().layers){
  if(!palette[layer.id]||paints.some(p=>p[0]===layer.id))continue;
  const key=layer.type+'-color';
  paints.push([layer.id,key,map.getPaintProperty(layer.id,key)])
 }
}
const railFilters=new Map();
function roadOpacity(){
 for(const id of ['rail','hx-rail','hx-ties']){
  if(!map.getLayer(id))continue;
  if(!railFilters.has(id))railFilters.set(id,map.getFilter(id));
  const filter=railFilters.get(id);
  map.setFilter(id,transitMode?filter:['all',filter,surfaceRail])
 }
 for(const id of ['stationArea','hx-stations','hx-station-line','hx-station-platform']){
  if(map.getLayer(id))map.setLayoutProperty(id,'visibility',transitMode?'visible':'none')
 }
 for(const id of ['street','major','avenue','hx-major','hx-street','hx-avenue']){
  if(map.getLayer(id))map.setPaintProperty(id,'line-opacity',transitMode?.84:map.getPitch()>65?1:['interpolate',['linear'],['zoom'],16,1,17,.22])
 }
}
function applyTheme(){
 const dark=theme==='dark';
 map.setSky(skyColors(dark));
 document.body.classList.toggle('light',!dark);$('themes').textContent=dark?'☼':'☾';
 $('themes').title=dark?'切换到明亮模式':'切换到暗色模式';
 for(const [id,key,ink] of paints)map.setPaintProperty(id,key,dark?ink:palette[id]);
 labels();refresh()
}
function changeLayer(on){
 if(transitMode!==on)releaseRoads();
 const u=new URL(location.href);
 if(on)u.searchParams.set('layer','transit');else u.searchParams.delete('layer');
 if(u.href!==location.href)history.replaceState(null,'',u);
 transitMode=on;$('drive').setAttribute('aria-pressed',String(!on));$('transit').setAttribute('aria-pressed',String(on));closeStation();requestPackets();
 roadOpacity();
 labels();refresh()
}
function showMenu(on){menu.hidden=!on;$('layerToggle').setAttribute('aria-expanded',String(on))}
function update(){
 const p=map.getCenter();$('pos').textContent=p.lat.toFixed(5)+'°, '+p.lng.toFixed(5)+'° · Z'+map.getZoom().toFixed(1);
 $('tilt').textContent=map.getPitch()>1?'2D':'3D';$('north').style.transform='rotate('+(-map.getBearing())+'deg)'
}
function fold(v){cityLayout=null;labels();document.body.classList.toggle('folded',v);$('fold').setAttribute('aria-expanded',String(!v))}
fold(innerWidth<=640);$('fold').onclick=()=>fold(!document.body.classList.contains('folded'));
$('layers').hidden=$('tilt').hidden=false;
$('layerToggle').onclick=()=>showMenu(menu.hidden);
document.addEventListener('pointerdown',e=>{if(!$('layers').contains(e.target))showMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')showMenu(false)});
$('online').onclick=()=>{showMenu(false);map.fitBounds(countryExtent,{padding:overviewPadding(),duration:650})};
$('tilt').onclick=()=>map.easeTo({pitch:map.getPitch()>1?0:48});
$('plus').onclick=()=>map.zoomIn();$('minus').onclick=()=>map.zoomOut();$('north').onclick=()=>map.resetNorthPitch();
$('drive').onclick=()=>{changeLayer(false);showMenu(false)};
$('transit').onclick=()=>{changeLayer(true);showMenu(false)};
$('themes').onclick=()=>{theme=theme==='dark'?'bright':'dark';applyTheme()};
$('hideText').onchange=e=>{
 textHidden=e.target.checked;
 resetLabels();
 streetDirty=true;cityLayout=null;
 if(textHidden){
  streetLabels=[];items=[];landNames=[];poiRows=[];paintPois=()=>{}
 }else{
  rebuild();refresh(false)
 }
 requestPackets();labels()
};
$('iconSize').oninput=e=>{iconSize=+e.target.value;$('sizeText').textContent=iconSize+' px';labels()};
function jump(x,y,z=17.8){panel.close();map.easeTo({center:[x/1e6,y/1e6],zoom:z,duration:550})}
function results(){
 const out=$('results'),q=input.value.trim().toLowerCase();out.replaceChildren();
 function row(name,info,click){
  const el=document.createElement('button');el.type='button';el.textContent=name;
  const sub=document.createElement('small');sub.textContent=info;el.append(sub);el.onclick=click;out.append(el)
 }
  const pos=q.split(/[,，\s]+/).map(Number);
  if(pos.length===2&&Math.abs(pos[0])<85.05&&Math.abs(pos[1])<=180)row(q,'前往坐标',()=>jump(pos[1]*1e6,pos[0]*1e6));
  if(!q)return;
  if(!searchIndex&&!out.children.length){out.textContent='正在读取地名…';return}
  const list=searchIndex||[];
  const center=map.getCenter(),dist=a=>Math.hypot(a[1]/1e6-center.lng,a[2]/1e6-center.lat);
  for(const [n,x,y,info] of list.filter(p=>p[0].toLowerCase().includes(q)).sort((a,b)=>Number(b[0]===q)-Number(a[0]===q)||dist(a)-dist(b)).slice(0,80))row(n,info||'',()=>jump(x,y))
 if(!out.children.length)out.textContent='当前数据中没有匹配结果'
}
function openPanel(){
 showMenu(false);closeStation();input.value='';
 panel.querySelector('h3').textContent='搜索';input.placeholder='地点、车站或纬度，经度';
 panel.showModal();input.focus();results();
 const request=searchRequest=new AbortController();
 data('search',request.signal).then(list=>{
  if(!request.signal.aborted){searchIndex=list;results()}
 }).catch(()=>{if(!request.signal.aborted)$('results').textContent='地名索引加载失败'})
}
let searchRequest;
panel.onclose=()=>{searchRequest?.abort();searchIndex=null;$('results').replaceChildren()};
$('search').onclick=$('pos').onclick=openPanel;input.oninput=results;
panel.querySelector('form').onsubmit=e=>{e.preventDefault();$('results').querySelector('button')?.click()};
$('closeBtn').onclick=()=>panel.close();$('api').onclick=()=>{panel.close();$('online').click()};
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('share').textContent='已复制';setTimeout(()=>$('share').textContent='分享位置',1600)}catch{input.value=location.href;input.select()}};
$('stationClose').onclick=closeStation;
$('retryTransit').onclick=()=>requestPackets(true);
map.on('click',pickStation);
map.on('movestart',()=>{if(!selectedRoute)closeStation()});
map.on('move',labels);
let vectorRoads=map.getPitch()>65;
map.on('pitch',()=>{
 const next=map.getPitch()>65;
 if(next===vectorRoads)return;
 vectorRoads=next;
 if(next)releaseRoads();
 if(map.getLayer('hx-street'))roadOpacity()
});
map.on('moveend',()=>{streetDirty=true;update();refresh();requestPackets();if(missingTiles.size)recoverTiles()});
map.on('resize',()=>{streetDirty=true;labels();refresh();requestPackets()});
map.on('rotate',update);
map.on('style.load',()=>{registerPaints();roadOpacity();applyTheme();update();requestPackets()});
map.on('zoomend',()=>{
 if(detailed&&!paints.some(a=>a[0]==='building-3d')){registerPaints();roadOpacity();applyTheme()}
});
map.on('sourcedata',e=>{
 if(e.sourceId===nation)streetDirty=true;
 if(e.sourceId==='openmaptiles'||(e.sourceId===nation&&!canvasStats.detailedRoads))scheduleRoads(false);
 if([nation,'surfaces','openmaptiles','country','points'].includes(e.sourceId))refresh(false);

});
function firstMapFrame(){
 if(!startup.isConnected||!map.getLayer('land'))return;
 if(!map.loaded()&&!map.queryRenderedFeatures([innerWidth/2,innerHeight/2],{layers:['land','hx-street','hx-water']}).length)return;
 map.off('render',firstMapFrame);finishStartup()
}
map.on('render',firstMapFrame);
function mapReady(){firstMapFrame();refresh()}
if(map.loaded())mapReady();else map.once('load',mapReady);
map.on('error',tileError);
map.on('webglcontextrestored',()=>{releaseRoads();recoverTiles();refresh()});
window.addEventListener('online',()=>{recoverTiles();requestPackets(true);refresh()});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){resetLabels();blocks.clear();releaseRoads()}
 else{map.resize();recoverTiles();refresh();requestPackets();labels()}
});
document.addEventListener('dblclick',e=>{
 if(e.target.closest('button,header,aside,footer,nav,dialog,#stationCard,.maplibregl-ctrl'))e.preventDefault()
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeStation()});
update();
transitMode=new URLSearchParams(location.search).get('layer')==='transit';
$('drive').setAttribute('aria-pressed',String(!transitMode));
$('transit').setAttribute('aria-pressed',String(transitMode));
$('themes').textContent=theme==='dark'?'☼':'☾';
if(map.getLayer('land')){registerPaints();applyTheme();roadOpacity()}
requestPackets();
