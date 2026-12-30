const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(process.env.MOBILE?{viewport:{width:402,height:714},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{viewport:{width:940,height:620}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 await p.goto((process.argv[2]||'https://test.local/index.html')+'?layer=transit#17/9.508842/155.864228');
 for(const [name,x,y,z,bearing] of [['gaoyang',155.864228,9.508842,17.35,-48],['changyong',155.76566,9.48645,18.3,20],['shenjiahu',155.87192,9.504416,17.6,0]]){
 await p.evaluate(([x,y,z,bearing])=>map.jumpTo({center:[x,y],zoom:z,bearing,pitch:52}),[x,y,z,bearing]);
 await p.waitForFunction(()=>map.getLayer('hx-station-platform')&&map.queryRenderedFeatures({layers:['hx-station-platform']}).length>0);
 if(name!=='shenjiahu')await p.waitForFunction(()=>map.queryRenderedFeatures({layers:['building-3d']}).some(f=>Object.values(detailHalls).flat().includes(f.id)));
 await p.waitForTimeout(900);
 const result=await p.evaluate(()=>{
  const layers=map.getStyle().layers.map(l=>l.id);
  const ids=Object.values(detailHalls).flat();
  return {
   below:['hx-station-line','hx-station-platform'].every(k=>['hx-buildings','building-3d','hx-station-hall','hx-stations','stationArea'].every(id=>layers.indexOf(k)<layers.indexOf(id))),
   blue:['hx-stations','stationArea'].every(id=>map.getPaintProperty(id,'fill-color')==='#547fc3'),
   halls:[...new Set(map.queryRenderedFeatures({layers:['building-3d']}).filter(f=>ids.includes(f.id)).map(f=>f.id))],
   duplicates:map.queryRenderedFeatures([innerWidth/2,innerHeight/2],{layers:['hx-station-hall']}).length
  }
 });
 console.log(name,result);
 assert(result.below&&result.blue&&!result.duplicates);
 if(process.env.TAG)await p.screenshot({path:'../archive/screenshots/'+name+process.env.TAG+'13.png',scale:'css'})
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}})()
