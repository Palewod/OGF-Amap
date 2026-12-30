const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const c=await b.newContext({viewport:{width:402,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const root=process.argv[2]||'https://test.local/';
 const errors=[];
 c.on('page',page=>{page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});page.on('dialog',d=>d.accept())});
 await c.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 const p=await c.newPage(),m=await c.newPage();
 p.setDefaultTimeout(12000);m.setDefaultTimeout(15000);
 if(!process.env.REAL)await c.route('https://overpass.opengeofiction.net/**',r=>{
  const stop=r.request().url().includes('network');
  return r.fulfill({json:{elements:[stop?{type:'way',id:42758376,center:{lat:24.1159872,lon:141.8940319},tags:{name:'临川谷',railway:'station'}}:{type:'node',id:452069544,lat:9.51032,lon:155.8636756,tags:{name:'ToDays',shop:'convenience'}}]}})
 });
 await p.goto(root+'huaxia/admin.html');await m.goto(root+'index.html?layer=transit#17/9.51032/155.8636756');
 async function snap(page,id){
  if(process.env.PREVIEW)await page.screenshot({path:'../archive/screenshots/'+id+'15.png',scale:'css',fullPage:page===p})
 }
 async function editor(stop){
  await p.check('input[value='+(stop?'stop':'poi')+']');
  await p.fill('#tag',stop?'network=新沪捷运':'name=ToDays');
  await p.setInputFiles('#file',path.join(__dirname,'../huaxia/logos/jinsha.svg'));
  await p.click('#check');
  await p.waitForSelector('#save:enabled',{timeout:55000});
  console.log(await p.innerText('#matches'));await snap(p,'editor');
  await p.click('#save');await p.waitForSelector('#save:disabled');
 }
 await editor(false);
 await m.waitForFunction(()=>typeof placedLabels!=='undefined'&&placedLabels.some(s=>s.logo?.startsWith('user-')&&logoImages.get(s.logo)?.naturalWidth));
 await m.waitForTimeout(500);await snap(m,'poi');
 await m.evaluate(()=>map.jumpTo({center:[141.8940319,24.1159872],zoom:17}));
 await editor(true);
 await m.waitForFunction(()=>placedLabels.some(s=>s.stop?.logo?.startsWith('user-')&&logoImages.get(s.stop.logo)?.naturalWidth));
 await m.waitForTimeout(500);await snap(m,'stop');await snap(p,'history');
 await p.fill('#filter','新沪捷运');await p.click('.record button');
 await m.waitForFunction(()=>network.stops.some(s=>s.id==='w42758376'&&!s.logo?.startsWith('user-')));
 await p.click('button:text("重新上传")');assert.equal(await p.inputValue('#tag'),'network=新沪捷运');
 await editor(true);
 assert.equal(await p.locator('.record').count(),3);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('Local save, map, revoke and replacement OK');
 let published=[],trees=[],sha=0,png;
 await c.route('**/custom/*/logo.png',r=>r.fulfill({body:png,contentType:'image/png'}));
 await c.route('https://api.github.com/**',async r=>{
  const req=r.request(),url=req.url(),data=req.postDataJSON();
  if(url.endsWith('/git/blobs'))png=Buffer.from(data.content,'base64');
  let json={sha:String(++sha)};
  if(url.endsWith('/commits/main'))json.commit={tree:{sha:'initial'}};
  if(url.includes('/contents/'))json={content:Buffer.from(JSON.stringify(published)).toString('base64')};
  if(url.endsWith('/git/trees')){
   assert(data.base_tree);trees.push(data.tree);published=JSON.parse(data.tree[0].content);
  }
  if(req.method()==='PATCH')assert.equal(data.force,false);
  return r.fulfill({json})
 });
 await p.click('#shared');await p.fill('#token','mock');await p.click('#connect');
 await editor(false);
 await p.waitForSelector('.record');await p.waitForSelector('#connect:enabled');assert(published.length&&trees[0].length>2);
 await m.evaluate(()=>localStorage.removeItem(LogoRules.index));
 await c.route('**/custom/index.json',r=>r.fulfill({json:published}));
 await c.route('**/custom/*/*.json*',r=>{
  const file=trees[0].find(f=>new URL(r.request().url()).pathname.endsWith(f.path));
  return r.fulfill({json:JSON.parse(file.content)})
 });
 await m.goto(root+'index.html?layer=transit&shared=1#17/9.51032/155.8636756');
 await m.waitForFunction(id=>typeof placedLabels!=='undefined'&&placedLabels.some(s=>s.logo==='user-'+id&&logoImages.get(s.logo)?.naturalWidth),published[0].id);
 await p.click('.record button');await p.waitForSelector('button:text("重新上传")');
 assert(published[0].revoked&&trees[1].slice(1).every(f=>f.sha===null));
 assert.deepEqual(errors,[]);console.log('Mock public publish and revoke OK')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
