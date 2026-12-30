const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const page=await b.newPage({viewport:{width:402,height:714},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 await page.goto((process.argv[2]||'https://test.local/index.html')+'?layer=transit#15.6/24.11744/141.890595');
 const dir='../archive/screenshots/symbols';
 if(process.env.PREVIEW)fs.mkdirSync(dir,{recursive:true});
 for(const [name,lng,lat,zoom] of [['line',141.890595,24.11744,15.6],['number',157.552,11.489,18.3],['arrow',152.9499,15.44009,18],['far',141.890595,24.11744,13.5]]){
  await page.evaluate(([lng,lat,zoom])=>map.jumpTo({center:[lng,lat],zoom}),[lng,lat,zoom]);
  await page.waitForFunction(k=>typeof placedLabels!=='undefined'&&(k==='far'?network.tracks.length&&!network.exits?.length:k==='line'?placedLabels.some(s=>s.draw===drawRouteBadge):placedLabels.some(s=>s.draw===drawExit&&!!s.ref===(k==='number'))),name,{timeout:14000});
  await page.waitForTimeout(800);
  const [badges,exits]=await page.evaluate(()=>[drawRouteBadge,drawExit].map(f=>placedLabels.filter(s=>s.draw===f).map(s=>s.ref)));
  console.log(name,badges,exits);
  if(name==='line')assert(badges.length&&!exits.length);
  if(name==='far')assert(!badges.length&&!exits.length);
  if(name==='number')assert(exits.some(Boolean));
  if(name==='arrow')assert(exits.includes(''));
  if(process.env.PREVIEW)await page.screenshot({path:dir+'/'+name+'.png',scale:'css'})
 }
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
