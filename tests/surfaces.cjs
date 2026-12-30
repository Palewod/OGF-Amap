const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:402,height:714},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))errors.push(m.text().slice(0,160))});
 await p.route('https://test.local/**',r=>r.fulfill({path:path.join(process.env.SITE||'.',new URL(r.request().url()).pathname)}));
 if(!process.argv[2])await p.route('https://ogfvector.infinatio.us/**',r=>r.fulfill({status:204}));
 await p.goto((process.argv[2]||'https://test.local/index.html')+'?layer=transit#15.1/9.6444/155.83202');
 const dir='../archive/screenshots/land7';if(process.env.PREVIEW)fs.mkdirSync(dir,{recursive:true});
 const capture=async name=>{if(process.env.PREVIEW){await p.waitForTimeout(450);await p.screenshot({path:dir+'/'+name+'.png',scale:'css'})}};
 await p.waitForFunction(()=>typeof network!=='undefined'&&network.tracks.length&&Object.values(network.routes).some(r=>r.ref==='JE'));
 await p.waitForTimeout(400);
 assert(await p.evaluate(()=>!placedLabels.some(s=>s.draw===drawRouteBadge&&s.ref==='JE')));
 await capture('je');
 for(const [k,x,y,z] of [['runway',141.144,24.498,13.9],['track',142.0065,24.1809,16.5],['pitch',142.72245,25.02331,17],['scrub',161.8721,25.76619,17],['orchard',161.9636,25.8798,16]]){
  await p.evaluate(([x,y,z])=>map.jumpTo({center:[x,y],zoom:z}),[x,y,z]);
  const layers=await p.evaluate(k=>map.getStyle().layers.filter(l=>l.id.startsWith('ogf-'+k)).map(l=>l.id),k);
  await p.waitForFunction(layers=>map.queryRenderedFeatures({layers}).length>0,layers,{timeout:13000});
  console.log(k,layers);await capture(k);
  if(k==='track')await p.click('#themes')
 }
 for(const [mode,x,y] of [['tram',156.004347,12.064014],['light_rail',157.585397,11.616562]]){
  await p.evaluate(([x,y])=>map.jumpTo({center:[x,y],zoom:16.2}),[x,y]);
  await p.waitForFunction(mode=>placedLabels.some(s=>s.draw===drawRailMarker&&!s.small&&s.stop.mode===mode),mode);
  console.log(mode);await capture(mode)
 }
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
