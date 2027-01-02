// Only markers that survived label placement can be picked.
const stationHits=[];
let stopRequest;
const stopMode={railway:'铁路线',bus:'公共汽车',subway:'地铁',light_rail:'轻轨',train:'铁路',monorail:'单轨',tram:'有轨电车',ferry:'轮渡'};
function stationHit(stop,x,y,w=15,h=15){
 stationHits.push({stop,x,y,w,h})
}
function closeStation(){
 clearRoute();stopRequest?.abort();stopRequest=null;
 $('stationCard').hidden=true
}
function stationBadge(badge,line,ink){
 const ref=line.ref?.trim();
 badge.textContent=ref||stopMode[line.mode]||'线路';
 if(!ref||ref.length>8){
  badge.style.backgroundColor=ink.color;badge.style.color=ink.text;
  return
 }
 const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
 const style=badgeStyles.get(line.badge);
 canvas.setAttribute('aria-hidden','true');
 badge.className='shaped';badge.append(canvas);
 function paint(){
  const number=routeLayout(g,ref,style),d=Math.min(devicePixelRatio,3);
  const width=Math.ceil(number.half*26/9);
  canvas.width=Math.round(width*d);canvas.height=Math.round(26*d);
  canvas.style.width=width+'px';
  g.translate(canvas.width/2,canvas.height/2);g.scale(canvas.height/18,canvas.height/18);
  drawRouteBadge(g,{x:0,y:0,style,number,ref,ink})
 }
 paint();
 if(!badgeArt&&/^[a-z0-9]+$/i.test(ref))loadBadgeArt().then(ok=>{if(ok&&canvas.isConnected)paint()})
}
function showStation(stop){
 if(stop.members){
  closeStation();
  map.easeTo({center:stop.p.map(v=>v/1e6),zoom:Math.max(splitZoom+.3,map.getZoom()+.5),duration:motionPreference.matches?0:350});
  return
 }
 closeStation();showMenu(false);
 $('stationCard').hidden=false;
 $('stationName').textContent=stop.name||stop.ref||'未命名站点';
 const kind=stopMode[stop.mode]||'公交站';
 $('stationKind').textContent=kind+(stop.ref?' · '+stop.ref:'');
 const out=$('stationServices');
 out.replaceChildren();
 const say=text=>{out.textContent=text};

 say('正在读取本站线路…');
 const req=stopRequest=new AbortController();
 stationRelations(stop,req.signal).then(([calls,routes])=>{
  if(req.signal.aborted)return;
  const membership=calls[stop.id];
  if(!membership){say('当前数据中未找到本站所属线路关系');return}
  out.replaceChildren();
  for(const [id,refs] of Object.entries(membership)){
   const line=routes[id],ink=routeInk(line.color||'#3285ed');
   for(const ref of new Set(refs)){
    const row=serviceButton('',()=>selectRoute(stop,line,String(ref)));
    row.className='service';
    const badge=document.createElement('b'),title=document.createElement('span'),detail=document.createElement('small');
    stationBadge(badge,line,ink);
    title.textContent=line.name||stopMode[line.mode]||'未命名线路';
    detail.textContent=(stopMode[line.mode]||'线路')+' · 关系 '+ref;
    title.append(detail);row.append(badge,title,'›');out.append(row)
   }
  }
 }).catch(()=>{
  if(req.signal.aborted)return;
  say('线路暂时无法读取');
  const button=document.createElement('button');button.textContent='重试';
  button.onclick=()=>showStation(stop);out.append(button)
 })
}
function pickStation({point}){
 let best,score=Infinity;
 for(const h of stationHits){
  const dx=Math.abs(h.x-point.x),dy=Math.abs(h.y-point.y);
  if(dx>h.w||dy>h.h)continue;
  const d=dx*dx+dy*dy;
  if(d<score){score=d;best=h.stop}
 }
 if(best)showStation(best);else closeStation()
}

// Some members (e.g. railway relations without passenger service geometry)
// are not part of the rendered layer. Query only the selected OGF object.
async function stationRelations(stop,signal){
 if(!stop.id){
  const [x,y]=stop.p;
  const filter=stop.mode==='bus'?'[highway=bus_stop]':'[amenity=ferry_terminal]';
  const rows=await overpass('nwr(around:35,'+y/1e6+','+x/1e6+')'+filter+'[name='+JSON.stringify(stop.name)+'];out center;',signal);
  if(rows.length!==1)return [{},{}];
  stop.id=rows[0].type[0]+rows[0].id
 }
 if(cellIndex?.[stop.cell]?.includes('d')){
  try{
   const result=await data('transit/d-'+stop.cell,signal);
   if(result[0][stop.id])return result
  }catch(e){if(signal.aborted)throw e}
 }
 const type={n:'node',w:'way',r:'relation'}[stop.id[0]];
 const id=stop.id.slice(1);
 if(!type||!/^\d+$/.test(id))return [{},{}];
 const url='https://opengeofiction.net/api/0.6/'+type+'/'+id+'/relations.json';
 return readBytes(url,signal,bytes=>{
  const routes={},calls={};
  for(const r of JSON.parse(new TextDecoder().decode(bytes)).elements){
   const t=r.tags||{};
   if(t.type!=='route'&&t.type!=='route_master')continue;
   const color=t.colour||t.color||'';
   routes[r.id]={name:t['name:zh']||t.name,ref:t.ref,mode:t.route||t.route_master,badge:t['ogap:badge']?.trim().toLowerCase(),
    color:/^(#[0-9a-f]{3,6}|[a-z]+)$/i.test(color)&&CSS.supports('color',color)?color:'#537fad'};
   calls[r.id]=[String(r.id)]
  }
  return [Object.keys(calls).length?{[stop.id]:calls}:{},routes]
 },4500)
}

// One selected relation. Geometry is handed off to MapLibre's worker, not
// projected point by point in the label loop.
let selectedRoute=null;
const routeSource='selected-service';
function clearRoute(){
 if(!selectedRoute)return;
 selectedRoute=null;
 requestPackets();
 for(const id of ['service-line','service-halo'])if(map.getLayer(id))map.removeLayer(id);
 if(map.getSource(routeSource))map.removeSource(routeSource);
 labels()
}
async function overpass(query,signal){
 const url='https://overpass.opengeofiction.net/api/interpreter?data='+encodeURIComponent('[out:json][timeout:18][maxsize:33554432];'+query);
 const response=await fetch(url,{signal});
 if(!response.ok)throw Error('查询服务暂不可用');
 const data=await response.json();
 if(data.remark||!data.elements)throw Error('查询未完成');
 return data.elements
}
function routeData(rows,id,line){
 const rel=rows.find(e=>e.type==='relation'&&String(e.id)===id);
 if(!rel?.members)throw Error('未找到线路关系');
 const tags=rel.tags||{},mode=tags.route||line.mode;
 const info=new Map(rows.map(e=>[e.type[0]+e.id,e]));
 const paths=[],stops=[],bounds=new maplibregl.LngLatBounds();
 const valid=p=>Number.isFinite(p?.lon)&&Number.isFinite(p.lat);
 for(const m of rel.members){
  const key=m.type[0]+m.ref,e=info.get(key),t=e?.tags||{};
  const role=m.role||'';
  if(/^(stop|platform|station)/.test(role)||t.highway==='bus_stop'||t.public_transport||
     ['station','halt','tram_stop','platform'].includes(t.railway)||['ferry_terminal','bus_station'].includes(t.amenity)){
   const p=e?.center||e||m;
   if(!valid(p))continue;
   const name=t['name:zh']||t.name||'';
   const last=stops.at(-1);
   if(last&&name&&last.name===name&&last.platform!==role.startsWith('platform')&&
      Math.hypot(last.p[0]-p.lon*1e6,last.p[1]-p.lat*1e6)<1200)continue;
   const pos=[p.lon,p.lat];bounds.extend(pos);
   stops.push({id:key,p:[p.lon*1e6,p.lat*1e6],pos,name,mode,platform:role.startsWith('platform')});
  }else if(m.type==='way'&&m.geometry&&!/^(outer|inner|depot)/.test(role)){
   let part=[];
   for(const p of m.geometry){
    if(!valid(p)){part=[];continue}
    const q=[p.lon,p.lat];part.push(q);bounds.extend(q);
    if(part.length===2)paths.push(part)
   }
  }
 }
 if(!paths.length&&!stops.length)throw Error('该关系暂无路径或站点数据');
 let color=tags.colour||tags.color||'';
 if(/^[0-9a-f]{6}$/i.test(color))color='#'+color;
 const ink=routeInk(/^(#[\da-f]{3}|#[\da-f]{6}|[a-z]+)$/i.test(color)&&CSS.supports('color',color)?color:mode==='ferry'?'#2188bd':line.color||'#3285ed').color;
 return {paths,stops,bounds,ink,tags,mode}
}
function serviceButton(text,action){
 const button=document.createElement('button');
 button.type='button';button.textContent=text;button.onclick=action;
 return button
}
async function selectRoute(stop,line,id){
 if(!/^\d+$/.test(id))return;
 stopRequest?.abort();clearRoute();
 const req=stopRequest=new AbortController(),out=$('stationServices');
 const back=serviceButton('‹ '+stop.name,()=>showStation(stop));
 const link=document.createElement('a');
 link.href='https://opengeofiction.net/relation/'+id;link.target='_blank';link.rel='noopener noreferrer';link.textContent='关系 '+id+' ↗';
 $('stationKind').textContent=stopMode[line.mode]||'线路';
 $('stationName').textContent=[line.ref,line.name].filter(Boolean).join(' · ')||'线路详情';
 out.replaceChildren('正在加载线路…',back);
 const timer=setTimeout(()=>req.abort(),22000);
 try{
  const rows=await overpass('rel('+id+')->.r;.r out geom;(node(r.r);way(r.r)[public_transport];way(r.r)[railway~"^(platform|station|halt)$"];way(r.r)[amenity~"^(bus_station|ferry_terminal)$"];rel(r.r)[public_transport];);out tags center;',req.signal);
  if(stopRequest!==req)return;
  const {paths,stops,bounds,ink,tags,mode}=routeData(rows,id,line);
  selectedRoute={stops,ink,origin:stop.id,showRail:mode==='bus'||mode==='trolleybus'};
  if(selectedRoute.showRail)requestPackets();
  if(paths.length){
   map.addSource(routeSource,{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:paths}}});
   const boat=mode==='ferry';
   for(const [key,width,color] of [['service-halo',boat?3.5:7,'#ffffff'],['service-line',boat?2:4.5,ink]]){
    map.addLayer({id:key,type:'line',source:routeSource,layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':color,'line-width':width,...(boat?{'line-dasharray':[8/width,6/width]}:{})}})
   }
  }
  const ends=[tags.from||stops[0]?.name,tags.to||stops.at(-1)?.name].filter(Boolean);
  $('stationKind').textContent=[stopMode[mode]||mode,tags.operator||tags.network,stops.length?stops.length+' 站':'',paths.length?'':'仅有站点'].filter(Boolean).join(' · ');
  $('stationName').textContent=[tags.ref||line.ref,ends.length===2?ends.join(' → '):tags.name||line.name].filter(Boolean).join(' · ')||'线路详情';
  const actions=document.createElement('div');actions.append(back,link);
  out.replaceChildren(actions);out.scrollTop=0;
  const bottom=Math.min(innerHeight*.5,innerHeight-$('stationCard').getBoundingClientRect().top+22);
  labels();
  map.fitBounds(bounds,{padding:{left:80,right:74,top:Math.min(136,innerHeight*.23),bottom},maxZoom:17,duration:motionPreference.matches?0:520})
 }catch(err){
  if(stopRequest!==req)return;
  clearRoute();
  out.replaceChildren(req.signal.aborted?'查询超时':'线路暂时无法显示',serviceButton('重试',()=>selectRoute(stop,line,id)),back,link)
 }finally{clearTimeout(timer)}
}
function drawServiceStop(g,s){
 if(s.origin){g.beginPath();g.arc(s.x,s.y,11,0,Math.PI*2);g.fillStyle=s.ink;g.save();g.globalAlpha*=.28;g.fill();g.restore()}
 g.beginPath();g.arc(s.x,s.y,s.end?6:4,0,Math.PI*2);
 g.fillStyle=s.end?s.ink:'#fff';g.strokeStyle=s.end?'#fff':s.ink;
 g.lineWidth=2;g.fill();g.stroke()
}
function serviceLabels(g,boxes,w,h,dark){
 const {stops,ink}=selectedRoute,visible=[];
 const bounds=map.getBounds();
 for(let i=0;i<stops.length;i++){
  const stop=stops[i];if(!bounds.contains(stop.pos))continue;
  const {x,y}=map.project(stop.pos);
  if(x<0||y<0||x>w||y>h)continue;
  const key='service/'+stop.id+'/'+i;
  const s=placeSymbol(key,drawServiceStop,...stop.pos,x,y);
  s.ink=ink;s.origin=stop.id===selectedRoute.origin;s.end=i===0||i===stops.length-1;s.stop=stop;s.hitWidth=s.hitHeight=16;
  boxes.push([x,y,6]);visible.push({key,stop,x,y,end:s.end})
 }
 g.font='600 13px '+mapTypeface(false);
 for(const {key,stop,x,y} of visible.sort((a,b)=>b.end-a.end)){
  if(!stop.name)continue;
  const half=g.measureText(stop.name).width/2+3;
  for(const [u,v] of [[x+half+9,y],[x-half-9,y],[x,y-21],[x,y+21]]){
   if(u<half||u>w-half||v<10||v>h-10||boxes.some(([a,b,k])=>Math.abs(u-a)<half+k&&Math.abs(v-b)<18))continue;
   const s=placeSymbol(key+'/name',drawName,...stop.pos,x,y,u,v);
   Object.assign(s,{name:stop.name,font:g.font,color:dark?'#eff5ff':'#37465b',halo:dark?'#182a41':'#fff',outline:3,stop,hitWidth:half,hitHeight:12});
   boxes.push([u,v,half]);break
  }
 }
}
