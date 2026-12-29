const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const p=await b.newPage({viewport:{width:402,height:714},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  let offline=true,failures=0,success=0;
  const errors=[];
  p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
  await p.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
  const entry=process.argv[2]||'https://test.local/index.html';
  let headers=0;
  await p.route('**/hx-0.bin*',r=>{
   headers++;
   if(offline)return r.abort();
   return r.fallback()
  });
  await p.goto(entry);
  await p.waitForFunction(()=>typeof missingTiles!=='undefined'&&missingTiles.has('country'),null,{timeout:18000});
  assert(headers>=3);
  const before=headers;
  offline=false;
  await p.evaluate(()=>window.dispatchEvent(new Event('online')));
  await p.waitForFunction(()=>map.queryRenderedFeatures({layers:['land']}).length>0,null,{timeout:18000});
  assert(headers>before);
  console.log('index recovered',headers);
  offline=true;
  await p.route('https://ogfvector.infinatio.us/**',r=>{
   if(offline){failures++;return r.abort()}
   success++;return r.continue()
  });
  await p.goto(entry+'?layer=transit#14.7/9.64621/156.07560/110/48');
  await p.waitForFunction(()=>typeof missingTiles!=='undefined'&&missingTiles.has(nation),null,{timeout:18000});
  console.log('failed requests',failures,'missing',await p.evaluate(()=>missingTiles.get(nation).size));
  assert(failures>=3);
  offline=false;
  await p.evaluate(()=>window.dispatchEvent(new Event('online')));
  await p.waitForFunction(()=>map.queryRenderedFeatures({layers:['hx-buildings']}).length>0&&map.queryRenderedFeatures({layers:['hx-street','hx-avenue','hx-major']}).length>0,null,{timeout:24000});
  console.log('retried',success,'visible',await p.evaluate(()=>['hx-buildings','hx-street','hx-avenue'].map(id=>map.queryRenderedFeatures({layers:[id]}).length)));
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
