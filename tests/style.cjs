const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:402,height:714},isMobile:true,hasTouch:true,deviceScaleFactor:3});
 const dir='../archive/screenshots/style8/';if(process.env.PREVIEW)fs.mkdirSync(dir,{recursive:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const url=process.argv[2]||'https://test.local/index.html';
 await p.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 let open;const gate=new Promise(r=>open=r);
 await p.route('**/hx-0.bin*',async r=>{await gate;return r.fallback()});
 await p.goto(url,{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#mapLoading');
 await p.waitForTimeout(550);
 assert(await p.locator('[role="progressbar"]').isVisible());
 if(process.env.PREVIEW)await p.screenshot({path:dir+'loading.png',scale:'css'});
 if(process.env.SLOW)await p.waitForSelector('#retryMap:visible',{timeout:15000});
 open();
 await p.waitForFunction(()=>!document.getElementById('mapLoading')&&map.queryRenderedFeatures({layers:['land']}).length>0);
 await p.unroute('**/hx-0.bin*');
 await p.goto(url+'?layer=transit#15.25/9.646138/156.080835/0/37');
 await p.waitForFunction(()=>typeof placedLabels!=='undefined'&&placedLabels.some(s=>s.draw===drawStreetText&&s.name)&&map.queryRenderedFeatures({layers:['hx-ties']}).length>0);
 for(const theme of ['dark','bright']){
  if(theme==='bright')await p.tap('#themes');
  await p.waitForTimeout(800);
  const result=await p.evaluate(()=>({light:map.getLight().intensity,colors:['hx-buildings','building-3d'].map(id=>map.getPaintProperty(id,'fill-extrusion-color')),streets:placedLabels.filter(s=>s.draw===drawStreetText&&s.name).length,arrows:placedLabels.filter(s=>s.draw===drawStreetText&&!s.name).length,loaded:!document.getElementById('mapLoading')}));
  console.log(theme,result);
  assert(result.loaded&&result.streets&&result.arrows);
  assert.equal(result.colors[0],result.colors[1].at(-1));
  assert.equal(result.colors[0],theme==='dark'?'#2b3a54':'#d5d4d4')
 }
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
