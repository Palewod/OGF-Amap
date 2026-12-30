// A retry budget is shared by all callers for each resource. Abort stale
// requests when the user leaves the viewport. Never cache a failed promise.
const dataRequests=new Map();
async function readBytes(url,signal,check,limit=9000){
 for(let attempt=0;attempt<3;attempt++){
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const controller=new AbortController(),cancel=()=>controller.abort();
  signal?.addEventListener('abort',cancel,{once:true});
  const timeout=setTimeout(cancel,limit+attempt*2000);
  try{
   const r=await fetch(url,{signal:controller.signal,cache:attempt?'reload':'default'});
   if(!r.ok)throw Error('HTTP '+r.status);
   const bytes=await r.arrayBuffer();
   return check?check(bytes):bytes
  }catch(e){
   if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
   if(attempt===2)throw Error('Data unavailable: '+url,{cause:e});
  }finally{clearTimeout(timeout);signal?.removeEventListener('abort',cancel)}
  await new Promise(ok=>setTimeout(ok,250*(attempt+1)))
 }
}
function data(file,signal,suffix=''){
 const decode=buffer=>{
  const b=new Uint8Array(buffer);
  const raw=b[0]===31&&b[1]===139?fflate.gunzipSync(b):b;
  return JSON.parse(new TextDecoder().decode(raw))
 };
 return readBytes(file+'.bin?v='+dataVersion+suffix,signal,decode)
}
// Only retain the visible half-degree cells. A contiguous track can occur
// in two cells, so its snapshot ID is also its de-duplication key.
let network={tracks:[],stops:[],routes:{}},cellIndex,packetEpoch=0,lastPacketKey='',shapesKey='';
const packets=new Map();
let packetTimer=0;
function packetWindow(){
 const z=map.getZoom(),need=transitMode&&z>=3;
 if(!need&&z<14)return [];
 if(z<9)return ['overview'];
 const b=map.getBounds(),files=[],logos=[];
 for(let x=Math.floor(2*b.getWest());x<=Math.floor(2*b.getEast());x++)
 for(let y=Math.floor(2*b.getSouth());y<=Math.floor(2*b.getNorth());y++){
  const k=x+'_'+y,groups=cellIndex?.[k];
  if(z>=14&&logoCells.has(k))logos.push('l-'+k);
  if(z>=14&&facilityCells.has(k))logos.push('f-'+k);
  if(!groups)continue;
  if(need&&groups.includes('r'))files.push('r-'+k);
  if(z>=(need?11.5:14)&&groups.includes('s'))files.push('s-'+k);
  if(z>=16.5&&groups.includes('e'))files.push('e-'+k);
  if(z>=14&&groups.includes('a'))files.push('a-'+k)
 }
 return files.concat(logos)
}
// Build once per packet update, before viewport clipping. Cap the diameter
// so a chain of similarly named stops cannot absorb another interchange.
const splitZoom=15.75;
function stationGroups(stops){
 const buckets=new Map(),out=[];
 for(const stop of stops){
  const key=stop.mode+'/'+stop.name;
  let list=buckets.get(key);
  if(!list)buckets.set(key,list=[]);
  const [x,y]=stop.p,cos=Math.cos(y*Math.PI/180e6);
  const group=list.find(a=>a.every(s=>Math.hypot((s.p[0]-x)*cos,s.p[1]-y)<250/0.11132));
  if(group)group.push(stop);
  else{const a=[stop];list.push(a);out.push(a)}
 }
 return out.map(members=>{
  if(members.length===1)return members[0];
  const {name,mode}=members[0],p=[0,0];
  for(const s of members){p[0]+=s.p[0];p[1]+=s.p[1]}
  p[0]/=members.length;p[1]/=members.length;
  return {name,mode,p,members,id:'group-'+members.map(s=>s.id).sort().join('-'),
   terminals:members.find(s=>s.terminals.length)?.terminals||[]}
 })
}


function materialize(){
 const routes={},tracks=[],stops=[],exits=[],shapes=[],seen=new Set(),areaIds=new Set(),areas=[];
 for(const [file,obj] of packets){
  if(file.startsWith('e-')){for(const row of obj)exits.push(row);continue}
  if(file.startsWith('a-')){
   areas.push(file);
   for(const [id,ring] of obj)if(!areaIds.has(id)){
    areaIds.add(id);
    shapes.push({type:'Feature',id,properties:{},geometry:{type:'Polygon',coordinates:[ring]}})
   }
   continue
  }
  if(file.startsWith('f-')){areas.push(file);continue}
  if(file.startsWith('l-'))continue;
  const [rows,styles]=obj;
  for(const i in styles){
   const [mode,color,ref]=styles[i];routes[i]={mode,color,ref}
  }
  if(file.startsWith('s-')){
   const marks=packets.get('l-'+file.slice(2))?.[0];
   for(const [id,x,y,name,mode,ref,ids,terminals] of rows){
    const icons=marks?.[id];
    if(name?.trim())stops.push({id,p:[x,y],name:name.trim(),mode,ref,routes:ids,terminals,cell:file.slice(2),
     logo:Array.isArray(icons)?icons[0]:icons,icons:Array.isArray(icons)?icons:null});
   }
  }else for(const [id,p,ids] of rows){
   if(seen.has(id))continue;
   seen.add(id);
   let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity;
   for(let i=0;i<p.length;i+=2){
    l=Math.min(l,p[i]);r=Math.max(r,p[i]);b=Math.min(b,p[i+1]);t=Math.max(t,p[i+1])
   }
   const colors=new Set(),lines=ids.filter(i=>{
    const color=routes[i].color;
    if(colors.has(color))return false;
    colors.add(color);return true
   });
   tracks.push({id,p,lines,box:[l,b,r,t]})
  }
 }
 stops.sort((a,b)=>Number(a.mode==='tram')-Number(b.mode==='tram')||b.routes.length-a.routes.length);
 const branded=[];
 for(const [file,obj] of packets)if(file.startsWith('l-'))branded.push(...obj[1]);
 network={tracks,stops,groups:stationGroups(stops),routes,exits,branded};
 const key=areas.join('/');
 if(key!==shapesKey){
  shapesKey=key;
  stationBuildingIds=[];
  for(const file of areas){
   if(!file.startsWith('f-'))continue;
   for(const [id,kind,height,base,rings] of packets.get(file)){
    if(areaIds.has(id))continue;
    areaIds.add(id);
    if(kind==='hall'&&id[0]==='w')stationBuildingIds.push(10*parseInt(id.slice(1),10));
    if(kind==='hall'&&detailHalls[id])continue;
    const parts=rings.map(r=>{
     const points=[];
     for(let i=0;i<r.length;i+=2)points.push([r[i]/1e6,r[i+1]/1e6]);
     return points
    });
    const geometry=kind==='line'?{type:'LineString',coordinates:parts[0]}:{type:'Polygon',coordinates:parts};
    shapes.push({type:'Feature',properties:{kind,height,base},geometry})
   }
  }
  scheduleBuildingFilter();
  const geo={type:'FeatureCollection',features:shapes};
  const src=map.getSource('station-shapes');
  if(src)src.setData(geo);
  else if(shapes.length){
   map.addSource('station-shapes',{type:'geojson',data:geo,maxzoom:16});
   map.addLayer({id:'hx-stations',type:'fill',filter:['!', ['has','kind']],source:'station-shapes',minzoom:14,paint:{'fill-color':theme==='dark'?'#547fc3':palette['hx-stations'],'fill-opacity':['interpolate',['linear'],['zoom'],14,0,16,.48]}},'stationArea');
   paints.push(['hx-stations','fill-color','#547fc3']);
   function facility(kind,type,night,day,paint){
    const id='hx-station-'+kind,prop=type+'-color';
    palette[id]=day;
    map.addLayer({id,type,source:'station-shapes',minzoom:14,filter:['==',['get','kind'],kind],
     paint:{...paint,[prop]:theme==='dark'?night:day}},kind==='hall'?'hx-buildings':'hx-stations');
    paints.push([id,prop,night])
   }
   facility('platform','fill','#8483aa','#c7c3dc',{'fill-opacity':.93});
   facility('line','line','#8483aa','#c7c3dc',{'line-width':['interpolate',['exponential',2],['zoom'],14,1,17,6,20,48]});
   facility('hall','fill-extrusion','#77799f','#c5c2da',{
    'fill-extrusion-height':['get','height'],'fill-extrusion-base':['get','base'],
    'fill-extrusion-vertical-gradient':false})
  }
 }
 rebuild();labels()
}
function requestPackets(force=false){
 clearTimeout(packetTimer);
 packetTimer=setTimeout(()=>loadWindow(force),0)
}
async function loadWindow(force){
 const z=map.getZoom();
 if(z>=9&&(transitMode||z>=14)&&!cellIndex){
  if(dataRequests.has('index'))return;
  const job=data('transit/index',undefined,'-e1');
  dataRequests.set('index',job);
  try{cellIndex=await job}
  catch{packetError();return}
  finally{dataRequests.delete('index')}
  return loadWindow(true)
 }
 const files=packetWindow(),key=files.join('|');
 if(!force&&key===lastPacketKey)return;
 lastPacketKey=key;
 const epoch=++packetEpoch,keep=new Set(files);
 $('retryTransit').hidden=true;
 for(const [k,c] of dataRequests)if(k!=='index'&&!keep.has(k)){c.abort();dataRequests.delete(k)}
 let dirty=false;
 for(const k of packets.keys())if(!keep.has(k)){packets.delete(k);dirty=true}
 if(dirty)materialize();
 const missing=files.filter(f=>!packets.has(f));
 if(!missing.length)return;
 let failed=false;
 async function next(){
  while(missing.length&&epoch===packetEpoch){
   const file=missing.shift();
   let ctrl=dataRequests.get(file);
   if(!ctrl){
    ctrl=new AbortController();
    ctrl.job=file.startsWith('l-')||file.startsWith('f-')?
      readBytes((file.startsWith('l-')?'logos/':'facilities/')+file.slice(2)+'.json?v='+dataVersion+'-12',ctrl.signal,b=>JSON.parse(new TextDecoder().decode(b))):
      data('transit/'+file,ctrl.signal);
    dataRequests.set(file,ctrl)
   }
   try{
    const payload=await ctrl.job;
    if(epoch===packetEpoch)packets.set(file,payload)
   }catch(e){if(!ctrl.signal.aborted&&!file.startsWith('l-'))failed=true}
   finally{if(dataRequests.get(file)===ctrl)dataRequests.delete(file)}
   if(epoch===packetEpoch){
    clearTimeout(packetTimerPaint);packetTimerPaint=setTimeout(materialize,30)
   }
  }
 }
 await Promise.all(Array.from({length:Math.min(4,missing.length)},next));
 if(epoch===packetEpoch&&failed){lastPacketKey=null;packetError()}
}
let packetTimerPaint;
function packetError(){
 $('retryTransit').hidden=false;
 notify('部分交通数据暂不可用，可在图层菜单重试',4500)
}
