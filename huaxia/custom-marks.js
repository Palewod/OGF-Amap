// The map reads only precomputed matches. No map gesture queries Overpass.
const userMarks=(()=>{
 const byCell=new Map(),records=new Map(),prefix=LogoRules.prefix;
 let shared=[],requested=false;
 function sync(){
  byCell.clear();records.clear();
  let mine=[];
  try{mine=LogoRules.local()}catch{}
  for(const [local,rows] of [[false,shared],[true,mine]]){
   for(const r of rows){
    if(r.revoked||!/^[a-f0-9]{24}$/.test(r.id))continue;
    records.set(r.id,{...r,local,order:records.size});
    for(const cell of r.cells){
     if(!byCell.has(cell))byCell.set(cell,[]);
     byCell.get(cell).push('u-'+r.id+'-'+cell)
    }
   }
  }
 }
 function start(){
  if(requested)return;
  requested=true;sync();
  fetch('custom/index.json',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).then(rows=>{
   if(!Array.isArray(rows)||!rows.length)return;
   shared=rows;sync();requestPackets(true)
  }).catch(()=>{requested=false})
 }
 async function load(file,signal){
  const [,id,cell]=file.split('-'),rule=records.get(id);
  if(rule.local)return JSON.parse(localStorage.getItem(prefix+id+'/'+cell)||'[]');
  return readBytes('custom/'+id+'/'+cell+'.json?v='+rule.updated,signal,b=>JSON.parse(new TextDecoder().decode(b)))
 }
 function visible(packets){
  const stops=new Map(),pois=new Map();
  for(const [file,rows] of packets){
   if(!file.startsWith('u-'))continue;
   const rule=records.get(file.split('-')[1]);
   if(!rule)continue;
   const table=rule.target==='stop'?stops:pois;
   for(const row of rows){
    const id=row[0],old=table.get(id);
    if(!old||old.order<rule.order)table.set(id,{order:rule.order,logo:'user-'+rule.id,row})
   }
  }
  return {stops,pois}
 }
 function src(key){
  const id=key.slice(5),rule=records.get(id);
  if(!rule)return '';
  return rule.local?localStorage.getItem(prefix+id+'/image'):'custom/'+id+'/logo.png'
 }
 addEventListener('storage',e=>{
  if(requested&&(e.key===null||e.key===LogoRules.index)){
   sync();requestPackets(true)
  }
 });
 return {byCell,start,load,visible,src}
})();
