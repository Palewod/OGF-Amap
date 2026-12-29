const symbolScale=z=>2**((z-16)*.085);
const picker=$('routePick'),panel=$('panel'),input=panel.querySelector('input'),menu=$('layerMenu');
let canvasStats={},pending,items=[],error=false,network={tracks:[],stops:[],routes:[]},iconSize=16,paintPois=()=>{},poiRows=[],searchIndex,mode='search',toast;
function notify(text,ms=2200){
 clearTimeout(toast);$('notice').textContent=text;$('notice').hidden=false;
 if(ms)toast=setTimeout(()=>$('notice').hidden=true,ms)
}
async function data(file){
 for(let attempt=0;attempt<3;attempt++){
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),18000);
  try{
   const r=await fetch(file+'.bin?v=1cc1a8ac93f0f851',{signal:abort.signal,cache:attempt?'reload':'default'});
   if(!r.ok)throw Error(file+' '+r.status);
   const bytes=new Uint8Array(await r.arrayBuffer());
   const raw=bytes[0]===31&&bytes[1]===139?fflate.gunzipSync(bytes):bytes;
   return JSON.parse(new TextDecoder().decode(raw))
  }catch(e){
   if(attempt===2)throw e;
   await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)))
  }finally{clearTimeout(timer)}
 }
}
let transitFailed=false;
function transitStatus(){
 $('retryTransit').hidden=!transitMode||!transitFailed;
 picker.disabled=!network.routes.length;
 picker.options[0].textContent=network.routes.length?'全部轨道线路':transitFailed?'线路暂不可用':'正在加载线路…'
}
function rebuild(){
 paintPois=poiRenderer({pois:poiRows,stops:network.stops})
}
function labels(){
 const canvas=$('labels'),d=devicePixelRatio,w=innerWidth,h=innerHeight,z=map.getZoom(),dark=theme==='dark';
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
 const c=canvas.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
 c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=3;c.strokeStyle=dark?'#1d2a40':'#fff';
 const boxes=[],seen=new Set(),used=new Map();
 // Reserve the fixed navigation controls in the label collision grid.
 for(const id of ['header','aside','#themes','#north','#layerToggle','footer','.maplibregl-ctrl-attrib','.maplibregl-ctrl-scale']){
  const el=document.querySelector(id);if(!el||el.hidden)continue;
  const rect=el.getBoundingClientRect();
  for(let y=rect.top;y<=rect.bottom+8;y+=14)boxes.push([rect.left+rect.width/2,y,rect.width/2+4])
 }
 const bounds=map.getBounds(),l=bounds.getWest()*1e6,r=bounds.getEast()*1e6,b=bounds.getSouth()*1e6,t=bounds.getNorth()*1e6;
 let lastX,lastY,pt;
 const project=(x,y)=>{if(lastX!==x||lastY!==y){lastX=x;lastY=y;pt=map.project([x/1e6,y/1e6])}return pt};
 const X=(x,y)=>project(x,y).x,Y=(x,y)=>project(x,y).y;
 if(transitMode&&z>=3){
  const tracks=network.tracks.filter(q=>q.box[0]<=r&&q.box[2]>=l&&q.box[1]<=t&&q.box[3]>=b);
  const stops=z<11.5?[]:network.stops.filter(({p:[x,y]})=>x>=l&&x<=r&&y>=b&&y<=t);
  c.save();drawTransit(c,{...network,tracks,stops},picker.value,X,Y,w,h,z,dark,boxes,seen);c.restore()
 }
 paintPois(c,X,Y,w,h,z,dark,boxes,seen,l,r,b,t,!transitMode);
 for(const [name,pos,rank] of items){
  if(seen.has(name))continue;
  const {x,y}=map.project(pos);if(x<0||x>w||y<17||y>h-12)continue;
  c.font=(rank<2?'600 14px ':'500 12px ')+mapTypeface(false);
  const size=c.measureText(name).width/2+8;
  if(size>120||x<size||w-x<size||boxes.some(([a,b,r])=>Math.abs(x-a)<size+r&&Math.abs(y-b)<(z<7?48:23)))continue;
  if((used.get(name)||[]).some(([a,b])=>Math.hypot(a-x,b-y)<120))continue;
  if(!used.has(name))used.set(name,[]);used.get(name).push([x,y]);boxes.push([x,y,size]);
  c.fillStyle=dark?(rank<2?'#ebf3ff':'#becfe4'):(rank<2?'#233d56':'#43596b');c.strokeText(name,x,y);c.fillText(name,x,y)
 }
}
// Coalesce tile bursts without postponing the first available road frame.
let roadFrame=0, roadTimer=0, nextRoadDraw=0;
function scheduleRoads(immediate){
 if(immediate){clearTimeout(roadTimer);roadTimer=0;nextRoadDraw=0}
 if(roadFrame||roadTimer||map.isMoving())return;
 if(map.getZoom()<roadZoom){canvasStats={};return}
 const wait=nextRoadDraw-performance.now();
 if(wait>0){
  roadTimer=setTimeout(()=>{roadTimer=0;scheduleRoads(false)},wait);
  return
 }
 roadFrame=requestAnimationFrame(()=>{
  roadFrame=0;
  if(map.isMoving()||map.getZoom()<roadZoom||!map.getSource('openmaptiles'))return;
  drawOnlineRoads();
  nextRoadDraw=performance.now()+80
 })
}
function refresh(cameraOrStyle=true){
 if(cameraOrStyle)scheduleRoads(true);
 clearTimeout(pending);pending=setTimeout(()=>{
 if(map.isMoving()||!map.getSource('openmaptiles'))return;
 const z=map.getZoom(),query=(sourceLayer,s='openmaptiles')=>map.querySourceFeatures(s,{sourceLayer});

 const unique=new Map();
 if(z>=12)for(const f of query('poi','points')){
  const [x,y]=f.geometry.coordinates,{kind,name}=f.properties;
  if(poiStyles[kind])unique.set(f.id,[kind,x*1e6,y*1e6,name]);
 }
 if(z>=12)nationalPoints(unique,query,z);
 poiRows=[...unique.values()];rebuild();
 const q=z>=13?query('labels'):query('cities','country');
 if(z>=7)for(const f of query('place',nation)){
  if(f.geometry.type==='Point'&&f.properties.name)q.push(f)
 }
 items=q.filter(f=>f.properties.name&&(z<13||f.properties.rank!==1)&&(z>=5||f.properties.rank<=1)).map(f=>[f.properties.name,f.geometry.coordinates,f.properties.rank||0]).sort((a,b)=>a[2]-b[2]||a[0].localeCompare(b[0]));
 labels()
 },75)
}
const palette={'hx-stations':'#9caee9',...nationalColors,bg:'#e2ecf2',land:'#eeeee7',border:'#9daebb',main:'#edb571',block:'#eae6dc',park:'#c1e3c6',water:'#a8d5f6',underground:'#bbb6de',stationArea:'#9caee9',stream:'#92c7ee',path:'#c9c6bc',street:'#fff',avenue:'#fff',major:'#fff9e8',rail:'#71859a','building-3d':'#d3d8df'};
let paints=[];
function applyTheme(){
 const dark=theme==='dark';
 document.body.classList.toggle('light',!dark);$('themes').textContent=dark?'☼':'☾';
 $('themes').title=dark?'切换到明亮模式':'切换到暗色模式';
 for(const [id,key,ink] of paints)map.setPaintProperty(id,key,dark?ink:palette[id]);
 labels();refresh()
}
function changeLayer(on){
 const u=new URL(location.href);
 if(on)u.searchParams.set('layer','transit');else u.searchParams.delete('layer');
 if(u.href!==location.href)history.replaceState(null,'',u);
 transitMode=on;$('drive').setAttribute('aria-pressed',String(!on));$('transit').setAttribute('aria-pressed',String(on));picker.hidden=!on;transitStatus();
 if(map.getLayer('street'))for(const id of ['street','major','avenue','hx-major','hx-street','hx-avenue'])map.setPaintProperty(id,'line-opacity',on?.84:['interpolate',['linear'],['zoom'],16,1,17,.22]);
 labels();refresh()
}
function showMenu(on){menu.hidden=!on;$('layerToggle').setAttribute('aria-expanded',String(on))}
function update(){
 const p=map.getCenter();$('pos').textContent=p.lat.toFixed(5)+'°, '+p.lng.toFixed(5)+'° · Z'+map.getZoom().toFixed(1);
 $('tilt').textContent=map.getPitch()>1?'2D':'3D';$('north').style.transform='rotate('+(-map.getBearing())+'deg)'
}
function fold(v){document.body.classList.toggle('folded',v);$('fold').setAttribute('aria-expanded',String(!v))}
fold(innerWidth<=640);$('fold').onclick=()=>fold(!document.body.classList.contains('folded'));
$('layers').hidden=$('tilt').hidden=false;
$('layerToggle').onclick=()=>showMenu(menu.hidden);
document.addEventListener('pointerdown',e=>{if(!$('layers').contains(e.target))showMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')showMenu(false)});
$('online').onclick=()=>{showMenu(false);map.fitBounds([[139.61,2.98],[167.12,37.29]],{padding:54,duration:800})};
$('tilt').onclick=()=>map.easeTo({pitch:map.getPitch()>1?0:48});
$('plus').onclick=()=>map.zoomIn();$('minus').onclick=()=>map.zoomOut();$('north').onclick=()=>map.resetNorthPitch();
$('drive').onclick=()=>{changeLayer(false);showMenu(false)};
$('transit').onclick=()=>changeLayer(true);picker.onchange=labels;
$('themes').onclick=()=>{theme=theme==='dark'?'bright':'dark';applyTheme()};
$('iconSize').oninput=e=>{iconSize=+e.target.value;$('sizeText').textContent=iconSize+' px';labels()};
function jump(x,y,z=17.8){panel.close();map.easeTo({center:[x/1e6,y/1e6],zoom:z,duration:550})}
function results(){
 const out=$('results'),q=input.value.trim().toLowerCase();out.replaceChildren();
 function row(name,info,click){
  const el=document.createElement('button');el.type='button';el.textContent=name;
  const sub=document.createElement('small');sub.textContent=info;el.append(sub);el.onclick=click;out.append(el)
 }
 if(mode==='lineNav'){
  network.routes.forEach((route,i)=>{
   if(!(route.name+' '+route.ref).toLowerCase().includes(q))return;
   row(route.name||route.ref,route.ref,()=>{
    picker.value=String(i);changeLayer(true);panel.close();
    const bounds=new maplibregl.LngLatBounds();
    for(const track of network.tracks)if(track.routes.includes(i)){const [l,b,r,t]=track.box;bounds.extend([l/1e6,b/1e6]);bounds.extend([r/1e6,t/1e6])}
    if(!bounds.isEmpty())map.fitBounds(bounds,{padding:64,maxZoom:16,duration:550})
   })
  })
 }else{
  const pos=q.split(/[,，\s]+/).map(Number);
  if(pos.length===2&&Math.abs(pos[0])<85.05&&Math.abs(pos[1])<=180)row(q,'前往坐标',()=>jump(pos[1]*1e6,pos[0]*1e6));
  if(mode==='search'&&!q)return;
  if(mode==='search'&&!searchIndex&&!out.children.length){out.textContent='正在读取地名…';return}
  const list=mode==='stations'?network.stops.map(s=>[s.name||s.id,...s.p,s.ref||'车站']):(searchIndex||[]).concat(network.stops.filter(s=>s.name).map(s=>[s.name,...s.p,s.ref||'车站']));
  const center=map.getCenter(),dist=a=>Math.hypot(a[1]/1e6-center.lng,a[2]/1e6-center.lat);
  for(const [n,x,y,info] of list.filter(p=>p[0].toLowerCase().includes(q)).sort((a,b)=>Number(b[0]===q)-Number(a[0]===q)||dist(a)-dist(b)).slice(0,80))row(n,info||'',()=>jump(x,y))
 }
 if(!out.children.length)out.textContent='当前数据中没有匹配结果'
}
function openPanel(key){
 mode=key;showMenu(false);input.value='';
 panel.querySelector('h3').textContent={search:'搜索',stations:'站点',lineNav:'线路'}[key];
 input.placeholder=key==='search'?'地点、车站或纬度，经度':key==='stations'?'搜索站点':'搜索线路';
 panel.querySelector('label span').textContent='';
 panel.showModal();input.focus();results();
 if(key==='search'&&!searchIndex)data('search').then(list=>{searchIndex=list;results()}).catch(()=>$('results').textContent='地名索引加载失败')
}
for(const id of ['search','stations','lineNav'])$(id).onclick=()=>openPanel(id);
$('pos').onclick=()=>openPanel('search');input.oninput=results;
panel.querySelector('form').onsubmit=e=>{e.preventDefault();$('results').querySelector('button')?.click()};
$('closeBtn').onclick=()=>panel.close();$('api').onclick=()=>{panel.close();map.easeTo(focus)};
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('share').textContent='已复制';setTimeout(()=>$('share').textContent='分享位置',1600)}catch{input.value=location.href;input.select()}};
map.on('move',labels);map.on('moveend',()=>{update();refresh()});map.on('rotate',update);
map.on('load',()=>{
 data('stations').then(geo=>{
  map.addSource('station-shapes',{type:'geojson',data:geo,maxzoom:16});
  map.addLayer({id:'hx-stations',type:'fill',source:'station-shapes',minzoom:14,paint:{'fill-color':'#547fc3','fill-opacity':['interpolate',['linear'],['zoom'],14,0,16,.48]}},'stationArea');
  paints.push(['hx-stations','fill-color','#547fc3']);
  if(theme!=='dark')map.setPaintProperty('hx-stations','fill-color',palette['hx-stations'])
 }).catch(()=>notify('车站区域加载失败'));
 if(!error&&!toast)$('notice').hidden=true;
 for(const layer of map.getStyle().layers)if(palette[layer.id]){
  const key=layer.type+'-color';paints.push([layer.id,key,map.getPaintProperty(layer.id,key)])
 }
 applyTheme();update();refresh()
});
map.on('sourcedata',e=>{
 if(e.sourceId==='openmaptiles'||e.sourceId===nation)scheduleRoads(false);
 if([nation,'openmaptiles','country','points'].includes(e.sourceId))refresh(false)
});
map.on('error',e=>{if(e.sourceId===nation){if(!error)notify('全国底图暂时不可用，已保留本地数据');return}console.error(e.error);error=true;notify('瓦片读取失败，请刷新重试',0)});
function loadTransit(){
 transitFailed=false;transitStatus();
 data('network').then(n=>{
 if(!n.routes.length||!n.tracks.length)throw Error('empty network');
 network=n;
 for(const track of n.tracks){
  const x=track.p.filter((_,i)=>i%2===0),y=track.p.filter((_,i)=>i%2===1);
  track.box=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]
 }
 const groups=new Map();
 n.routes.forEach((r,i)=>{
  const label=({bus:'公共汽车',ferry:'轮渡',subway:'地铁',train:'铁路',tram:'有轨电车',light_rail:'轻轨',monorail:'单轨'})[r.mode]||'轨道交通';
  if(!groups.has(label)){const group=document.createElement('optgroup');group.label=label;groups.set(label,group);picker.append(group)}
  groups.get(label).append(new Option(r.name||r.ref||label+' '+r.relations[0],String(i)))
 });
 $('stations').hidden=$('lineNav').hidden=false;
 transitStatus();rebuild();labels()
}).catch(transitError)
}
function transitError(e){
 console.error(e);transitFailed=true;transitStatus();notify('站点和线路数据加载失败，可在图层菜单重试')
}
$('retryTransit').onclick=loadTransit;
window.addEventListener('online',()=>{if(transitFailed)loadTransit()});
loadTransit();
update();changeLayer(new URLSearchParams(location.search).get('layer')==='transit');$('themes').textContent='☼';
