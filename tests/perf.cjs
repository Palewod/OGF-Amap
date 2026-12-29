// Offline A/B: same viewport, coordinates and local OGF data. No third-party service jitter.
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(process.argv[2]||'.'),count=+(process.argv[3]||3);
const positions={overview:'#3.7/17.03499/149.17429',transit:'?layer=transit#15.9/24.12473/142.01902/25/48',junction:'#18.1/24.11786/141.88905/7/0'};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 for(const [scene,hash] of Object.entries(positions)){
  const samples=[];
  for(let pass=0;pass<count;pass++){
   const p=await browser.newPage({viewport:{width:402,height:714},deviceScaleFactor:3,isMobile:true,hasTouch:true});
   const c=await p.context().newCDPSession(p);
   let bytes=0,traffic=0,requests=0;
   p.on('pageerror',e=>console.error(e));
   await p.route('https://test.local/**',async r=>{
    const name=new URL(r.request().url()).pathname;
    const file=path.join(root,name);
    if(!fs.existsSync(file))return r.fulfill({status:404});
    const length=fs.statSync(file).size;
    bytes+=length;requests++;
    if(/(network|stations)\.bin|transit\//.test(name))traffic+=length;
    return r.fulfill({path:file})
   });
   await p.route('https://ogfvector.infinatio.us/**',r=>r.fulfill({status:204}));
   await p.goto('https://test.local/index.html'+hash,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(s=>typeof map!=='undefined'&&map.isStyleLoaded()&&
     (s==='junction'?canvasStats.ways>0:s==='transit'?network.tracks.length>0:map.queryRenderedFeatures({layers:['land']}).length>0),scene,{timeout:12000});
   const ready=Math.round(await p.evaluate(()=>performance.now()));
   await p.waitForTimeout(1000);
   await c.send('HeapProfiler.collectGarbage');
   const heap=await c.send('Runtime.getHeapUsage');
   const obj=await p.evaluate(()=>{
    const count=network.tracks.length+network.stops.length;
    const canvas=[...document.querySelectorAll('canvas')].reduce((a,b)=>a+b.width*b.height,0)+(map.getSource('obi')?.getCanvas()?.width||0)*(map.getSource('obi')?.getCanvas()?.height||0);
    const draw=typeof paintLabels==='function'?paintLabels:labels;
    let start=performance.now();
    for(let i=0;i<60;i++)draw();
    const redraw=performance.now()-start;
    return {canvas,count,redraw:+redraw.toFixed(1)}
   });
   samples.push({bytes,traffic,requests,ready,heap:heap.usedSize,...obj});await p.close();
  }
  const median=Object.fromEntries(Object.keys(samples[0]).map(k=>[k,samples.map(s=>s[k]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]]));
  console.log(JSON.stringify({scene,median,samples}))
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
