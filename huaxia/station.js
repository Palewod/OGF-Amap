// Only markers that survived label placement can be picked.
const stationHits=[];
let stopRequest;
const stopMode={railway:'铁路线',bus:'公共汽车',subway:'地铁',light_rail:'轻轨',train:'铁路',monorail:'单轨',tram:'有轨电车',ferry:'轮渡'};
function stationHit(stop,x,y,w=15,h=15){
 stationHits.push({stop,x,y,w,h})
}
function closeStation(){
 stopRequest?.abort();stopRequest=null;
 $('stationCard').hidden=true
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
 if(!stop.id){
  say('当前数据中未找到本站所属线路关系');return
 }
 say('正在读取本站线路…');
 const req=stopRequest=new AbortController();
 stationRelations(stop,req.signal).then(([calls,routes])=>{
  if(req.signal.aborted)return;
  const membership=calls[stop.id];
  if(!membership){say('当前数据中未找到本站所属线路关系');return}
  out.replaceChildren();
  for(const [id,refs] of Object.entries(membership)){
   const line=routes[id],row=document.createElement('div'),badge=document.createElement('b');
   const ink=routeInk(line.color);
   badge.style.backgroundColor=ink.color;badge.style.color=ink.text;
   badge.textContent=line.ref||stopMode[line.mode]||'线路';
   const content=document.createElement('div'),title=document.createElement('strong');
   title.textContent=line.name||stopMode[line.mode]||'未命名线路';
   content.append(title);
   for(const ref of new Set(refs)){
    const a=document.createElement('a');
    a.href='https://opengeofiction.net/relation/'+encodeURIComponent(ref);
    a.textContent='关系 '+ref+' ↗';a.rel='noopener noreferrer';a.target='_blank';
    content.append(a)
   }
   row.append(badge,content);out.append(row)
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
   routes[r.id]={name:t['name:zh']||t.name,ref:t.ref,mode:t.route||t.route_master,
    color:/^(#[0-9a-f]{3,6}|[a-z]+)$/i.test(color)&&CSS.supports('color',color)?color:'#537fad'};
   calls[r.id]=[String(r.id)]
  }
  return [Object.keys(calls).length?{[stop.id]:calls}:{},routes]
 },4500)
}
