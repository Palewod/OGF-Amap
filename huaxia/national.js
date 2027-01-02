// National context. Detailed OGF extracts take precedence for road paint.
const nation='hx-national', nationalColors={};
function nationalLayers(){
 const layers=[];
 const cls=(...xs)=>['in',['get','class'],['literal',xs]];
 function add(id,layer,type,night,day,minzoom,filter,extra={}){
  id='hx-'+id;
  nationalColors[id]=day;
  layers.push({id,type,source:nation,'source-layer':layer,minzoom,...(filter?{filter}:{}),paint:{[type+'-color']:night,...extra}})
 }
 const width=(a,b,c)=>['interpolate',['exponential',1.7],['zoom'],6,a,14,b,19,c];
 add('grass','landcover','fill','#204841','#d5e8cb',6,cls('wood','grass','farmland','wetland'));
 // Share one fill layer and one classification between themes.
 const zones=[
  [['residential','neighbourhood'],'#29374c','#f1ede5'],
  [['commercial','office'],'#393953','#eee5f4'],
  [['retail','marketplace'],'#45394e','#f7e3eb'],
  [['industrial','warehouse','port'],'#383d47','#dedfe4'],
  [['railway','bus_station','transportation'],'#333f55','#dce1eb'],
  [['school','kindergarten','college','university','education'],'#454237','#f6edce'],
  [['hospital','clinic','healthcare'],'#493746','#fae1e4'],
  [['construction','brownfield','quarry','landfill'],'#403d3c','#e9dfd1'],
  [['military','government','civic','institutional'],'#3e3945','#e8dfe7'],
  [['cemetery','grave_yard','allotments','village_green','recreation_ground','garden'],'#254640','#d6e9cf'],
  [['farmland','farmyard','greenhouse_horticulture'],'#384537','#edeacb'],
  [['forest','wood'],'#1e423c','#c3dfc1'],
  [['stadium','sports_centre'],'#25474c','#d3ebe0']
 ];
 const zoneColor=i=>['match',['get','class'],...zones.flatMap(row=>[row[0],row[i]]),'rgba(0,0,0,0)'];
 add('settled','landuse','fill',zoneColor(1),zoneColor(2),7,
  cls(...zones.flatMap(row=>row[0])),{'fill-opacity':['interpolate',['linear'],['zoom'],7,.35,12,1]});
 add('green','park','fill','#115454','#c1e3c6',9);
 add('wetland','landcover','fill','#20484c','#bfded5',8,cls('wetland'));
 add('sand','landcover','fill','#58503e','#eadcb4',9,cls('sand','beach'));
 add('rock','landcover','fill','#414957','#d5d3ca',9,cls('rock','bare_rock','scree'));
 add('farms','landcover','fill','#344d40','#dae4b9',9,cls('farmland'));
 add('airport-ground','aeroway','fill','#353f53','#e0e1e6',10,cls('aerodrome','apron'));
 if(!hasSurfaces){
  add('vegetation','landcover','fill','#285346','#bcd7ad',10,['in',['get','subclass'],['literal',['scrub','heath','orchard','vineyard']]]);
  add('pitch','landuse','fill','#226152','#a4d9b3',13,cls('pitch'));
  add('taxiway','aeroway','line','#596780','#b5bdc9',11,cls('taxiway'),{'line-width':width(.3,4,128)});
  add('runway','aeroway','line','#78859d','#939faf',10,cls('runway'),{'line-width':width(.6,9,288)})
 }
 add('water','water','fill','#192e49','#a8d5f6',5);
 add('river','waterway','line','#194477','#92c7ee',9,null,{'line-width':width(.3,1.1,7)});
 const fade=['interpolate',['linear'],['zoom'],14,0,15,.8,16,.85,17,0];
 add('walk','transportation','line','#637088','#c4ab97',14,cls('path','track'),{
  'line-dasharray':[2.5,1.8],'line-width':width(.25,1,3)});
 // Case the street network as a group, keeping junctions open.
 const roads=[
  ['street',['minor','service','raceway','busway'],12,.3,2.3,23,'#40516a'],
  ['avenue',['tertiary','secondary'],9,.4,3.8,28,'#4a5c75'],
  ['major',['primary','motorway','trunk'],5,.65,5,36,'#576982']
 ];
 for(const [id,types,min,a,b,c] of roads)
  add(id+'-edge','transportation','line','#1e2c40','#9a9693',14,cls(...types),
   {'line-width':width(a,b+1.5,c+2),'line-opacity':fade});
 for(const [id,types,min,a,b,c,color] of roads)
  add(id,'transportation','line',color,'#fff',min,cls(...types),{'line-width':width(a,b,c)});
 add('rail','transportation','line','#67768c','#918d88',8,cls('rail','transit'),
  {'line-width':width(.35,.85,3),'line-opacity':['interpolate',['linear'],['zoom'],16,.94,17,.26]});
 add('ties','transportation','line','#67768c','#918d88',14,cls('rail'),{
  'line-width':width(1,3.4,8),'line-dasharray':[.22,1.9],
  'line-opacity':['interpolate',['linear'],['zoom'],14,0,15,.94,16,.95,17,0]});
 for(const layer of ['poi','place','transportation_name'])add(layer,layer,layer==='transportation_name'?'line':'circle','#ffffff','#ffffff',layer==='place'?7:13,null,{[layer==='transportation_name'?'line-opacity':'circle-opacity']:0});
 return layers
}
// Use the existing national source for broad cover and the OGF archive
// for exact sports grounds, vegetation and airport geometry.
function surfaceLayers(){
 const layers=[];
 function add(id,sourceLayer,type,night,day,minzoom,filter,extra={}){
  const key='ogf-'+id;
  nationalColors[key]=day;
  layers.push({id:key,source:'surfaces','source-layer':sourceLayer,type,minzoom,filter,
   paint:{[type+'-color']:night,...extra}})
 }
 const isKind=k=>['==',['get','kind'],k];
 for(const [k,night,day,z] of [
  ['scrub','#224c43','#bad8ac',10],['heath','#364d43','#d2dcaf',10],
  ['orchard','#2a554a','#b4dba1',10],['vineyard','#3c5649','#ccdfa0',10],
  ['apron','#41495b','#d4d7df',10],['pitch','#226152','#a4d9b3',13],
  ['track','#795151','#dda393',13],['helipad','#747d90','#a2adbc',13],
  ['taxiway','#525f75','#bec6d1',11],['runway','#738098','#969fad',10]
 ])add(k,'surface','fill',night,day,z,isKind(k));
 const scale=(z,w)=>['interpolate',['exponential',2],['zoom'],z,1,14,w,19,w*32];
 add('pitch-edge','surface','line','#77a699','#eff8ee',15,isKind('pitch'),{'line-width':1});
 for(const [k,night,day,z,w] of [
  ['track','#b57970','#cc846f',13,1.2],['taxiway','#596780','#b5bdc9',11,4],
  ['runway','#78859d','#939faf',10,9]
 ])add(k+'-line','axis','line',night,day,z,isKind(k),{'line-width':scale(z,w)});
 add('runway-center','axis','line','#c3cbd7','#f4f6fa',14,isKind('runway'),
  {'line-width':['interpolate',['linear'],['zoom'],14,.65,19,2.5],'line-dasharray':[6,5]});
 return layers
}

const nationwide={type:'vector',tiles:['ogfbase://tiles/{z}/{x}/{y}.pbf'],bounds:[139.612,2.983,167.116,37.289],minzoom:5,maxzoom:14,attribution:'<a href="https://ogfvector.infinatio.us/">OGF Vector</a>'};
const category={restaurant:'food',fast_food:'food',cafe:'coffee',pub:'bar',bar:'bar',bus_stop:'bus',bus_station:'bus',ferry_terminal:'ferry',airport:'airport',aerodrome:'airport',university:'school',college:'school',kindergarten:'school',pharmacy:'medical',clinic:'medical',doctors:'medical',supermarket:'shop',mall:'shop',department_store:'shop',convenience:'shop',post_office:'post',attraction:'sight',stadium:'sport',toilets:'toilet'};
function nationalPoints(unique,query,z,bounds){
 const keys=new Set(),key=([k,x,y,n])=>[k,n,Math.round(x/80),Math.round(y/80)].join('/');
 for(const p of unique.values())keys.add(key(p));
 for(const f of query('poi',nation)){
  if(f.geometry.type!=='Point')continue;
  const p=f.properties,[x,y]=f.geometry.coordinates;
  if(!bounds.contains([x,y]))continue;
  const k=[p.subclass,p.class].map(v=>category[v]||v).find(v=>Object.hasOwn(poiStyles,v));
  if(!k||z<poiStyles[k][0])continue;
  const row=[k,x*1e6,y*1e6,p['name:zh']||p.name||''],id=key(row);
  if(!keys.has(id)){unique.set(id,row);keys.add(id)}
 }
}
function nationalRoads(){
 return map.querySourceFeatures(nation,{sourceLayer:'transportation',
  filter:transitMode?undefined:['any',['!', ['in',['get','class'],['literal',['rail','transit']]]],surfaceRail]}).flatMap(f=>{
  const p=f.properties;
  if(!['rail','transit','service','minor','secondary','tertiary','motorway','trunk','primary','busway'].includes(p.class))return [];
  const railway=['rail','transit'].includes(p.class)?p.subclass||'rail':undefined;
  return [{geometry:f.geometry,properties:{...p,railway,oneway:p.oneway===1?'yes':p.oneway===-1?'-1':'no'}}]
 })
}

// The online tiles provide building heights in metres, including elevated parts.
function buildingPaint(){
 return {'fill-extrusion-color':'#2b3a54','fill-extrusion-vertical-gradient':false}
}
function nationalBuildings(){
 nationalColors['hx-buildings']='#d5d4d4';
 return {id:'hx-buildings',type:'fill-extrusion',source:nation,'source-layer':'building',minzoom:14,
  paint:{...buildingPaint(),
   'fill-extrusion-base':['max',0,['to-number',['get','render_min_height'],0]],
   'fill-extrusion-height':['max',0,['to-number',['get','render_height'],9]]}}
}

// Match footprints, not camera position, so one view can span both sources.
// The two tile sets use different IDs and slightly different quantization.
function preferDetailedBuildings(map){
 let pending,last='';
 function update(){
  if(!map.getLayer('hx-buildings')||map.isMoving()||map.getZoom()<14)return;
  const bins=new Map(),hidden=new Set();
  function center(f){
   const g=f.geometry,ring=g.type==='Polygon'?g.coordinates[0]:g.coordinates[0][0];
   let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity;
   for(const [x,y] of ring){l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y)}
   return [(l+r)*.5,(t+b)*.5,r-l,t-b]
  }
  const cell=.000035;
  for(const f of map.querySourceFeatures('openmaptiles',{sourceLayer:'areas',filter:['==',['get','kind'],'building']})){
   if(f.properties.part||f.geometry.type!=='Polygon'||f.geometry.coordinates.length>1)continue;
   const p=center(f),key=Math.floor(p[0]/cell)+','+Math.floor(p[1]/cell);
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push(p)
  }
  if(bins.size)for(const f of map.querySourceFeatures(nation,{sourceLayer:'building'})){
   if(f.id==null||hidden.has(f.id)||f.geometry.type!=='Polygon'||f.geometry.coordinates.length>1)continue;
   const p=center(f),x=Math.floor(p[0]/cell),y=Math.floor(p[1]/cell);
   search:for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
    const match=bins.get(i+','+j)?.some(q=>p.every((v,k)=>Math.abs(v-q[k])<cell*(k<2?1:1.5)));
    if(match){hidden.add(f.id);break search}
   }
  }
  const ids=[...hidden].sort((a,b)=>a-b),key=ids.join(',');
  if(last===key)return;
  last=key;
  map.setFilter('hx-buildings',ids.length?['!', ['in',['id'],['literal',ids]]]:null)
 }
 function schedule(){
  if(map.getZoom()<14||map.isMoving())return;
  clearTimeout(pending);pending=setTimeout(update,map.getPitch()>60?240:100)
 }
 map.on('moveend',schedule);
 map.on('moveend',()=>{if(map.getZoom()<14&&last){map.setFilter('hx-buildings',null);last=''}});
 map.on('sourcedata',e=>{if(e.sourceId===nation||e.sourceId==='openmaptiles')schedule()})
}

// Preserve MapLibre's normal pan cancellation. Retry only failed resources,
// and refresh the failed tile IDs rather than clearing the whole source.
maplibregl.addProtocol('ogfbase',async ({url},controller)=>{
 const parts=url.match(/^ogfbase:\/\/tiles\/(\d+\/\d+\/\d+\.pbf)$/);
 if(!parts)throw Error('Unknown tile');
 const data=await readBytes('https://ogfvector.infinatio.us/data/openmaptiles/'+parts[1],controller.signal,null,5000);
 return {data}
});
const missingTiles=new Map();
let recoveryTimer,autoRecovery=0,lastFailure=0;
function tileError(e){
 const id=e.sourceId,t=e.tile?.tileID?.canonical;
 if(e.error?.name==='AbortError')return;
 if(![nation,'openmaptiles','points','country','surfaces'].includes(id)){console.warn(e.error);return}
 const now=performance.now();
 if(now-lastFailure>60000)autoRecovery=0;
 lastFailure=now;
 if(!missingTiles.has(id))missingTiles.set(id,new Map());
 const tiles=missingTiles.get(id);
 if(t&&tiles.size<64)tiles.set(t.z+'/'+t.x+'/'+t.y,{z:t.z,x:t.x,y:t.y});
 if(!recoveryTimer&&autoRecovery<2){
  autoRecovery++;
  recoveryTimer=setTimeout(()=>{recoveryTimer=0;recoverTiles()},2500*autoRecovery)
 }
 notify('部分地图数据暂不可用，网络恢复后重试',3500)
}
function recoverTiles(){
 for(const [id,tiles] of missingTiles){
  const src=map.getSource(id);
  if(!src)continue;
  if(tiles.size)map.refreshTiles(id,[...tiles.values()]);
  else if(src.setUrl&&src.url)src.setUrl(src.url);
  else map.refreshTiles(id)
 }
 missingTiles.clear()
}

// Bound ground overlays to the near field, even when the sky is visible.
// Limit the depth of the overlay trapezoid to four centre distances.
function groundTop(h){
 const rad=Math.PI/180;
 return Math.max(-32,h*(.5-.375/(Math.tan(map.getVerticalFieldOfView()*rad/2)*Math.tan(map.getPitch()*rad))))
}
function groundBounds(){
 if(map.getPitch()<=60)return map.getBounds();
 const w=innerWidth,h=innerHeight,y=groundTop(h);
 const bounds=new maplibregl.LngLatBounds();
 for(const p of [[0,y],[w,y],[0,h],[w,h]])bounds.extend(map.unproject(p));
 return bounds
}
function skyColors(dark){
 return {'sky-color':dark?'#101d31':'#dce8ea','horizon-color':dark?'#33455d':'#f0f4f3',
  'fog-color':dark?'#314157':'#eef2f2','sky-horizon-blend':.32,'horizon-fog-blend':.12,'fog-ground-blend':.15}
}
function setupPerspective(map){
 // Keep MapLibre's gesture recognition, pointer capture and cancellation.
 // Its Mercator helper normally anchors pans at the pointer, even in the sky.
 function gestures(){
  const helper=map.cameraHelper;
  if(helper?.handleMapControlsPan&&helper.handlePanInertia){
   const pan=helper.handleMapControlsPan,inertia=helper.handlePanInertia;
   helper.handleMapControlsPan=function(event,tr,anchor){
    const mix=Math.min(1,(tr.pitch-60)/12);
    if(mix<=0)return pan.call(this,event,tr,anchor);
    const p=event.around,mid=tr.centerPoint;
    if(event.panDelta&&!event.zoomDelta&&!event.pitchDelta&&!event.bearingDelta){
     const d=event.panDelta;
     const y=Math.max(p.y,mid.y+tr.height*.17+Math.max(0,d.y));
     const at=p.clone();at.x+=(mid.x-p.x)*mix;at.y+=(y-p.y)*mix;
     tr.setLocationAtPoint(tr.screenPointToLocation(at.sub(d)),at);
    }else if(!event.pitchDelta&&p.y>=groundTop(tr.height)+tr.height*.08){
     pan.call(this,event,tr,anchor)
    }
   };
   helper.handlePanInertia=function(offset,tr){
    if(tr.pitch>60){
     const scale=Math.min(1,tr.height*.06/Math.max(1,offset.mag()));
     offset=offset.mult(scale);
     offset.y*=Math.cos(tr.pitch*Math.PI/180)*2
    }
    return inertia.call(this,offset,tr)
   }
  }
 }
 map.on('style.load',gestures);
 // Keep the near plane just short of the ground at the bottom of the screen.
 // Let the renderer recompute its far plane when the camera changes.
 function clip(){
  const tr=map.transform;
  if(!tr.overrideNearFarZ||!tr.clearNearFarZOverride)return;
  const near=tr.height*(.02+.016*(tr.pitch-70));
  if(tr.pitch>70&&tr.nearZ===near)return;
  if(!tr.autoCalculateNearFarZ)tr.clearNearFarZOverride();
  if(tr.pitch>70){
   tr.overrideNearFarZ(near,tr.farZ)
  }
 }
 map.on('move',clip);
 map.on('resize',clip);
 map.on('style.load',clip);
 const slider=document.getElementById('skyRange'),value=document.getElementById('skyValue');
 const names=['近','标准','远','超远'];
 let level=1,steep=false,hadDetails=false;
 try{
  const saved=Number(localStorage.getItem('ogap.skyRange')??1);
  if(names[saved])level=saved
 }catch{}
 slider.value=level;
 function preview(){
  value.textContent=names[slider.value];
  slider.setAttribute('aria-valuetext',value.textContent)
 }
 preview();
 slider.oninput=preview;
 // Only commit on release. A drag should not generate a burst of tile requests.
 slider.onchange=()=>{
  preview();level=Number(slider.value);
  try{localStorage.setItem('ogap.skyRange',slider.value)}catch{}
  if(steep)detail(true)
 };
 function detail(force){
  const next=map.getPitch()>(steep?59:63);
  if(force!==true&&next===steep&&(!next||hadDetails===detailed))return;
  hadDetails=detailed;
  steep=next;
  if(!steep){map.setSourceTileLodParams(9.314,3);return}
  map.setSourceTileLodParams(10,mobile?1.35:2);
  // Shift the distance at which building tiles drop a level of detail.
  // Retain full foreground resolution and never request beyond the source zoom.
  const bias=(mobile?[-1.7,0,1.45,2.35]:[-2,0,2.1,3.45])[level];
  if(!bias)return;
  for(const id of [nation,'openmaptiles']){
   const source=map.getSource(id),lod=source?.calculateTileZoom;
   if(!lod)continue;
   source.calculateTileZoom=(z,d,h,r,fov)=>{
    const base=lod(z,d,h,r,fov);
    const weight=Math.min(1,Math.max(0,(d/r-.15)*2.5));
    return base+Math.min(Math.max(0,Math.min(z-1,14.5)-base),bias*weight)
   }
  }
 }
 map.on('pitch',detail);
 map.on('style.load',detail);
 map.on('zoomend',detail)
}
