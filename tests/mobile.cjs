const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const p=await browser.newPage({viewport:{width:402,height:714},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 const errors=[],files=[];let railFailures=0,blockFailures=0;
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 await p.addInitScript(()=>{window.DecompressionStream=undefined});
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url()),f=u.pathname;
  if(f.endsWith('.bin'))files.push(f);
  if(f.includes('/transit/r-')&&!railFailures++)return r.abort();
  if(f.endsWith('/hx-detail-0.bin')&&!blockFailures++)return r.fulfill({body:'broken'});
  if(u.hostname==='test.local')return r.fulfill({path:path.join(__dirname,'..',f)});
  if(u.hostname==='ogfvector.infinatio.us'&&!process.argv[2])return r.fulfill({status:204});
  return r.continue()
 });
 await p.goto(process.argv[2]||'https://test.local/index.html');
 await p.waitForFunction(()=>typeof map!=='undefined'&&map.queryRenderedFeatures({layers:['land']}).length>0,null,{timeout:25000});
 await p.waitForTimeout(350);
 const initial=await p.evaluate(()=>[map.getZoom(),map.getCenter().toArray(),items.length,visualViewport.scale,location.hash]);
 console.log('start',initial,files.length);
 assert(initial[0]>2.8&&initial[0]<4.5);
 await p.waitForFunction(()=>cityLayout?.length>3);
 assert(await p.evaluate(()=>items.every((v,i)=>!i||items[i-1][2]<v[2]||
   (items[i-1][2]===v[2]&&items[i-1][3]>=v[3]))));
 assert(!files.some(f=>/network|stations|transit|hx-detail|hx-poi/.test(f)));
 assert.equal(await p.locator('#stations,#lineNav,#routePick').count(),0);
 const btn=p.locator('#themes');
 await btn.tap();await btn.tap();
 assert.equal(await p.evaluate(()=>visualViewport.scale),initial[3]);
 assert.equal(await p.evaluate(()=>map.getZoom()),initial[0]);
 await p.tap('#layerToggle');await p.tap('#transit');
 await p.waitForFunction(()=>network.tracks.length>0);
 await p.evaluate(()=>map.jumpTo({center:[141.890595,24.117440],zoom:18.1,bearing:7}));
 await p.waitForFunction(()=>stationHits.some(h=>h.stop.id==='w42759221')&&network.tracks.length&&network.tracks[0].p.length>1);

 const hit=await p.evaluate(()=>stationHits.find(h=>h.stop.id==='w42759221'));
 assert(!files.some(f=>f.includes('/transit/d-')));
 await p.touchscreen.tap(Math.round(hit.x),Math.round(hit.y));
 await p.waitForSelector('#stationCard:not([hidden])');
 await p.waitForFunction(()=>document.querySelector('#stationServices a')||document.querySelector('#stationServices button'),null,{timeout:30000});
 console.log('station',await p.locator('#stationCard').innerText());
 assert(await p.locator('#stationServices a').count()>0);
 assert(await p.evaluate(()=>document.querySelector('#stationCard').getBoundingClientRect().bottom<=
  document.querySelector('.maplibregl-ctrl-attrib').getBoundingClientRect().top));
 await p.tap('#stationClose');await p.evaluate(()=>map.jumpTo({center:[141.88905,24.11786]}));
 await p.tap('#layerToggle');await p.tap('#drive');
 await p.waitForFunction(()=>canvasStats.detailedRoads&&canvasStats.zebras>0&&network.tracks.length===0);
 console.log('crossing',await p.evaluate(()=>canvasStats));
 assert(blockFailures>1&&railFailures>1);
 await p.evaluate(()=>{changeLayer(true);map.jumpTo({center:[155.675027,6.337921],zoom:17.1,bearing:0})});
 await p.waitForFunction(()=>stationHits.some(h=>h.stop.mode==='bus'&&h.stop.id==='n276178161'));
 const bus=await p.evaluate(()=>stationHits.find(h=>h.stop.id==='n276178161'));
 await p.touchscreen.tap(Math.round(bus.x),Math.round(bus.y));
 await p.waitForSelector('#stationServices a',{timeout:24000});
 console.log('bus',await p.locator('#stationCard').innerText());
 await p.evaluate(()=>{changeLayer(false);map.jumpTo({center:[149,18],zoom:3.7})});
 await p.waitForFunction(()=>!map.getSource('obi')&&packets.size===0&&network.stops.length===0);
 assert(!files.some(f=>/network\.bin|stations\.bin/.test(f)));
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})()

