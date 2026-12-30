const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:402,height:714},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))errors.push(m.text().slice(0,150))});
 await p.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 const snap=async id=>{
  await p.waitForTimeout(1000);
  if(process.env.PREVIEW)await p.screenshot({path:'../archive/screenshots/'+id+'12.png',scale:'css'})
 };
 await p.goto((process.argv[2]||'https://test.local/index.html')+'?layer=transit#17/9.4864606/155.7653312');
 await p.waitForFunction(()=>typeof placedLabels!=='undefined'&&placedLabels.some(s=>s.stop?.icons&&s.draw===drawRailMarker)&&logoImages.get('jinsha')?.naturalWidth);
 await snap('dual');
 assert.deepEqual(await p.evaluate(()=>placedLabels.find(s=>s.stop?.icons&&s.draw===drawRailMarker).stop.icons),['jinsha','@train']);
 await p.evaluate(()=>map.jumpTo({center:[156.08079,9.64626],zoom:16.6,pitch:39}));
 await p.waitForFunction(()=>map.getLayer('hx-station-hall')&&map.queryRenderedFeatures({layers:['hx-station-hall']}).length>0);
 await snap('hall');
 assert(await p.evaluate(()=>map.queryRenderedFeatures({layers:['hx-station-platform']}).length>0));
 assert(await p.evaluate(()=>!map.queryRenderedFeatures([201,357],{layers:['hx-buildings']}).some(f=>stationBuildingIds.includes(f.id))));
 console.log('operator group and station layers passed');
 await p.tap('#themes');await snap('bright');
 await p.evaluate(()=>{changeLayer(false);map.jumpTo({center:[155.916373,9.485555],zoom:19.2,pitch:0})});
 await p.waitForFunction(()=>canvasStats.tracks>0);
 await snap('tracks');
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
