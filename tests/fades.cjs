const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 for(const phone of [true,false]){
  const page=await browser.newPage({viewport:phone?{width:402,height:714}:{width:1280,height:800},deviceScaleFactor:phone?3:1,isMobile:phone,hasTouch:phone});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
  await page.route('https://ogfvector.infinatio.us/**',r=>r.fulfill({status:204}));
  const entry=process.argv[2]||'https://test.local/index.html';
  await page.goto(entry+'?layer=transit#13.25/24.11744/141.890595');
  await page.waitForFunction(()=>typeof labelFades!=='undefined'&&placedLabels.some(s=>s.draw===drawRailName&&!s.stop.terminals.length)&&!paintFrame);
  // Drive the real layout across its zoom threshold. Sample exact midpoints
  // synchronously so even a slow software renderer can exercise reversal.
  const result=await page.evaluate(()=>{
   const real=performance.now.bind(performance);
   let t=real();performance.now=()=>t;
   try{
    const name=placedLabels.find(s=>s.draw===drawRailName&&!s.stop.terminals.length);
    const icon=placedLabels.find(s=>s.draw===drawRailMarker&&s.stop===name.stop);
    const values=[],take=()=>values.push([name.alpha,icon.alpha]);
    const zoom=z=>{map.jumpTo({zoom:z});paintLabels();take()};
    const tick=()=>{t+=fadeMs/2;renderSymbols(false);take()};
    zoom(12.85);
    const hit=stationHits.some(h=>h.stop.id===name.stop.id);
    tick();zoom(13.25);tick();zoom(12.85);tick();tick();
    const expired=![...labelFades.values()].includes(name);
    zoom(13.25);
    const returning=placedLabels.find(s=>s.draw===drawRailName&&s.stop.id===name.stop.id);
    const enter=[returning.alpha];
    for(let i=0;i<2;i++){tick();enter.push(returning.alpha)}
    return {name:name.name,values:values.slice(0,7),enter,expired,hit}
   }finally{performance.now=real}
  });
  console.log(phone?'phone':'desktop',result);
  assert.deepEqual(result.values,[1,.5,.5,1,1,.5,0].map(a=>[a,a]));
  assert.deepEqual(result.enter,[0,.5,1]);assert(result.expired&&!result.hit);
  await page.evaluate(()=>map.jumpTo({center:[142.01902,24.12473],zoom:15.9,pitch:40}));
  await page.waitForFunction(()=>placedLabels.some(s=>s.draw===drawPlaceIcon)&&placedLabels.some(s=>s.draw===drawName&&s.name)&&!paintFrame);
  const fading=await page.evaluate(()=>{
   const icons=placedLabels.filter(s=>s.draw===drawPlaceIcon);
   const names=placedLabels.filter(s=>s.draw===drawName);
   map.jumpTo({zoom:11.4});paintLabels();
   return [icons.filter(s=>!s.visible&&s.alpha>0).length,names.filter(s=>!s.visible&&s.alpha>0).length]
  });
  assert(fading.every(n=>n>0));console.log('retiring icons and text',fading);
  await page.waitForFunction(()=>!paintFrame&&railFrame===null&&labelFades.size===placedLabels.length);
  await page.evaluate(()=>{changeLayer(false);map.jumpTo({center:[149.61,17.035],pitch:0,zoom:4.3})});
  await page.waitForFunction(()=>cityLayout?.length>3&&!paintFrame);
  const cities=await page.evaluate(()=>{
   const previous=placedLabels.filter(s=>s.draw===drawName);
   map.jumpTo({zoom:3.5});paintLabels();
   return previous.filter(s=>!s.visible&&s.alpha>0).length
  });
  console.log('retiring cities',cities);
  assert(cities>0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>map.jumpTo({center:[142.01902,24.12473],zoom:15.9}));
  await page.waitForFunction(()=>placedLabels.some(s=>s.draw===drawPlaceIcon));
  assert(await page.evaluate(()=>{
   const immediate=placedLabels.every(s=>s.alpha===1);
   map.jumpTo({zoom:11.4});paintLabels();
   return immediate&&labelFades.size===placedLabels.length
  }));
  assert.deepEqual(errors,[]);await page.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
