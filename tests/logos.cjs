const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:402,height:714},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 await p.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 const snap=async id=>{
  await p.waitForTimeout(900);
  console.log(id,await p.evaluate(()=>placedLabels.filter(s=>s.draw===drawRailMarker||s.logo).map(s=>[s.stop?.name,s.stop?.mode,s.stop?.logo||s.logo,s.small])));
  if(process.env.PREVIEW)await p.screenshot({path:'../archive/screenshots/'+id+'.png',scale:'css'})
 };
 await p.goto((process.argv[2]||'https://test.local/index.html')+'?layer=transit#15.25/9.64215/156.080672');
 await p.waitForFunction(()=>typeof stationHits!=='undefined'&&stationHits.some(h=>h.stop.members&&h.stop.name==='和平路'));
 const hit=await p.evaluate(()=>stationHits.find(h=>h.stop.members&&h.stop.name==='和平路'));
 assert.deepEqual(hit.stop.p,[156080672,9642150]);
 await snap('group11');
 await p.touchscreen.tap(Math.round(hit.x),Math.round(hit.y));
 await p.waitForFunction(()=>placedLabels.filter(s=>s.draw===drawRailMarker&&s.stop.name==='和平路'&&!s.small).length===2);
 await snap('split11');
 const taps=await p.evaluate(()=>placedLabels.filter(s=>s.draw===drawRailMarker&&s.stop.name==='和平路').map(s=>[s.x,s.y,s.stop.id]));
 await p.evaluate(()=>{window.picked=[];const orig=showStation;showStation=s=>{picked.push(s.id);orig(s)}});
 for(const [x,y,id] of taps){
  await p.touchscreen.tap(Math.round(x),Math.round(y));
  await p.waitForSelector('#stationCard:not([hidden])');
  assert.equal(await p.evaluate(()=>picked.at(-1)),id);
  await p.tap('#stationClose');await p.waitForTimeout(350)
 }
 for(const [key,x,y,logo] of [['train11',155.916373,9.485555,'jinsha'],['post11',155.858129,9.512792,'gaoquan'],['brand11',152.960674,14.635009,'gaoquan']]){
  await p.evaluate(([x,y])=>map.jumpTo({center:[x,y],zoom:17}),[x,y]);
  await p.waitForFunction(k=>logoImages.get(k)?.naturalWidth&&placedLabels.some(s=>(s.logo||s.stop?.logo)===k),logo,{timeout:14000});
  await snap(key);
  assert(await p.evaluate(()=>network.stops.every(s=>s.name.trim())));
  if(key==='train11')assert.equal(await p.evaluate(()=>network.groups.find(s=>s.name==='高钢')?.members?.length),2)
 }
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
