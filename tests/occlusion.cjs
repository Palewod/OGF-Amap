const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(process.env.MOBILE?{viewport:{width:402,height:714},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{viewport:{width:940,height:620}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 await p.goto((process.argv[2]||'https://test.local/index.html')+'?layer=transit#17/9.508842/155.864228');
 for(const [name,x,y,z,bearing] of [['gaoping',155.780463,9.507778,17.5,20],['gaoyang',155.864228,9.508842,17.35,-48],['changyong',155.76566,9.48645,18.3,20],['shenjiahu',155.87192,9.504416,17.6,0]]){
 await p.evaluate(([x,y,z,bearing])=>map.jumpTo({center:[x,y],zoom:z,bearing,pitch:52}),[x,y,z,bearing]);
 await p.waitForFunction(()=>map.getLayer('hx-station-platform')&&map.queryRenderedFeatures({layers:['hx-station-platform']}).length>0);
 await p.waitForTimeout(900);
 const result=await p.evaluate(()=>{
  const layers=map.getStyle().layers.map(l=>l.id);
  return {
   below:['hx-station-line','hx-station-platform'].every(k=>['hx-buildings','building-3d','hx-stations','stationArea'].every(id=>layers.indexOf(k)<layers.indexOf(id))),
   blue:['hx-stations','stationArea'].every(id=>map.getPaintProperty(id,'fill-color')==='#547fc3'),
   baseColors:['hx-buildings','building-3d'].every(id=>map.getPaintProperty(id,'fill-extrusion-color')==='#2b3a54'),
   stationBuildings:layers.includes('hx-station-hall')||map.querySourceFeatures('station-shapes').some(f=>f.properties.kind==='hall')
  }
 });
 console.log(name,result);
 assert(result.below&&result.blue&&result.baseColors&&!result.stationBuildings);
 if(process.env.TAG)await p.screenshot({path:'../archive/screenshots/'+name+process.env.TAG+'14.png',scale:'css'})
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}})()
