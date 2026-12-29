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
 add('settled','landuse','fill','#33435b','#eae6dc',7,cls('residential','retail','industrial','commercial'));
 add('green','park','fill','#115454','#c1e3c6',9);
 add('water','water','fill','#192e49','#a8d5f6',5);
 add('river','waterway','line','#194477','#92c7ee',9,null,{'line-width':width(.3,1.1,7)});
 for(const [id,types,min,a,b,c] of [
  ['path',['path','track'],14,.3,.7,3],
  ['street',['minor','service','raceway','busway'],12,.3,1.5,13],
  ['avenue',['tertiary','secondary'],9,.4,2.3,19],
  ['major',['primary','motorway','trunk'],5,.65,3.3,26],
  ['rail',['rail','transit'],8,.35,1.2,4]
 ]){
  const i=['path','street','avenue','major','rail'].indexOf(id);
  add(id,'transportation','line',['#4e6378','#263040','#445569','#566981','#7186a0'][i],['#c9c6bc','#fff','#fff','#fff9e8','#71859a'][i],min,cls(...types),{'line-width':width(a,b,c),'line-opacity':['interpolate',['linear'],['zoom'],16,.94,17,.26]})
 }
 for(const layer of ['poi','place','transportation_name'])add(layer,layer,layer==='transportation_name'?'line':'circle','#ffffff','#ffffff',layer==='place'?7:13,null,{[layer==='transportation_name'?'line-opacity':'circle-opacity']:0});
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
 return map.querySourceFeatures(nation,{sourceLayer:'transportation'}).flatMap(f=>{
  const p=f.properties;
  if(!['rail','transit','service','minor','secondary','tertiary','motorway','trunk','primary','busway'].includes(p.class))return [];
  const railway=['rail','transit'].includes(p.class)?p.subclass||'rail':undefined;
  return [{geometry:f.geometry,properties:{...p,railway,oneway:p.oneway===1?'yes':p.oneway===-1?'-1':'no'}}]
 })
}

// The online tiles provide building heights in metres, including elevated parts.
function nationalBuildings(){
 nationalColors['hx-buildings']='#d3d8df';
 return {id:'hx-buildings',type:'fill-extrusion',source:nation,'source-layer':'building',minzoom:14,
  paint:{'fill-extrusion-color':'#526c8a',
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
  clearTimeout(pending);pending=setTimeout(update,100)
 }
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
 if(![nation,'openmaptiles','points','country'].includes(id)){console.warn(e.error);return}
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
