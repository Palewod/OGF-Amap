const {chromium}=require('playwright'),assert=require('node:assert'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:402,height:758},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.addInitScript(()=>{window.DecompressionStream=undefined});
 let tries=0;
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.pathname.endsWith('/network.bin')&&++tries===1)return r.abort();
  if(u.hostname==='test.local')return r.fulfill({path:path.join(__dirname,'..',u.pathname==='/'?'index.html':u.pathname)});
  if(u.hostname==='ogfvector.infinatio.us')return r.fulfill({status:204});
  return r.continue()
 });
 await p.goto((process.argv[2]||'https://test.local/')+'?layer=transit#12.8/9.51826/155.83861');
 await p.waitForFunction(()=>typeof network!=='undefined'&&network.routes.length>0,null,{timeout:25000});
 await p.waitForTimeout(500);
 const stats=await p.evaluate(()=>{
 let paths=0,c=document.querySelector('#labels').getContext('2d'),stroke=c.stroke;
 c.stroke=function(v){if(v instanceof Path2D)paths++;return stroke.apply(this,arguments)};
 labels();c.stroke=stroke;
 return {paths,options:picker.options.length,routes:network.routes.length,z:map.getZoom(),width:innerWidth}
 });
 console.log(stats,tries,errors);assert(stats.paths>0&&stats.options===stats.routes+1&&tries>=2&&!errors.length)
 }finally{await b.close()}
})()
