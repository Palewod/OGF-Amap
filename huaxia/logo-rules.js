// Same exact-tag query for the browser editor and the daily refresh.
const LogoRules=(()=>{
 const prefix='ogap:logos:1:',index=prefix+'index';
 function tag(raw){
  const pos=raw.indexOf('='),key=raw.slice(0,pos).trim(),value=raw.slice(pos+1).trim();
  if(pos<1||!/^[-a-zA-Z0-9_:\.]{1,64}$/.test(key)||!value||value.length>100||/[\x00-\x1f]/.test(value))throw Error('请输入一个有效标签，例如 name=ToDays');
  return [key,value]
 }
 function url(rule){
  const [k,v]=tag(rule.tag).map(s=>JSON.stringify(s)),f='['+k+'='+v+']';
  const stations=['[railway~"^(station|halt|tram_stop)$"]','[public_transport=station]','[highway=bus_stop]','[amenity~"^(bus_station|ferry_terminal)$"]'];
  const filters=rule.target==='stop'?stations:['amenity','office','shop','tourism','leisure','healthcare','historic','aeroway','craft','sport'].map(k=>'['+k+']');
  let q='[out:json][timeout:40];area(3600028652)->.a;';
  if(rule.target==='stop')q+='(rel(area.a)[type=route]'+f+';rel(area.a)[type=route_master]'+f+';)->.r;(.r;rel(r.r)[type=route];)->.routes;';
  q+='('+filters.map(t=>'nwr(area.a)'+f+t+';').join('');
  if(rule.target==='stop')q+=stations.map(t=>'nwr(r.routes)'+t+';').join('');
  return 'https://overpass.opengeofiction.net/api/interpreter?data='+encodeURIComponent(q+');out tags center 2001;')
 }
 function compile(rule,data){
  if(data.remark||!Array.isArray(data.elements))throw Error('OGF 查询未完成，请稍后再试');
  if(data.elements.length>2000)throw Error('超过 2,000 个匹配对象，请改用更具体的标签');
  const cells={};let count=0;
  for(const e of data.elements){
   const t=e.tags||{},p=e.center||e;
   if(!Number.isFinite(p.lon)||!Number.isFinite(p.lat))continue;
   const station=['station','halt','tram_stop'].includes(t.railway)||t.public_transport==='station'||t.highway==='bus_stop'||['bus_station','ferry_terminal'].includes(t.amenity);
   const name=t['name:zh']||t.name||'';
   if(station!==(rule.target==='stop')||station&&!name.trim())continue;
   const x=Math.round(p.lon*1e6),y=Math.round(p.lat*1e6),key=Math.floor(x/5e5)+'_'+Math.floor(y/5e5);
   const id=e.type[0]+e.id;
   (cells[key]??=[]).push([id,x,y,name||t.brand||'']);count++
  }
  return {cells,count}
 }
 function local(){return JSON.parse(localStorage.getItem(index)||'[]')}
 return {tag,url,compile,prefix,index,local}
})();
if(typeof module!=='undefined')module.exports=LogoRules;

