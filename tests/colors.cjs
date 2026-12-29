const {chromium}=require('playwright'),assert=require('node:assert'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 for(const mobile of [false,true]){
 const p=await b.newPage({viewport:mobile?{width:402,height:758}:{width:1440,height:800},isMobile:mobile,hasTouch:mobile});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))errors.push(m.text().slice(0,150))});
 await p.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 await p.goto((process.argv[2]||'https://test.local/index.html')+'?layer=transit#15/9.63999/156.07278/0/48');
 await p.waitForFunction(()=>typeof routeInk==='function'&&Object.keys(network.routes).length);
 for(const dark of [false,true]){
 const report=await p.evaluate(dark=>{
  if((theme==='dark')!==dark)document.querySelector('#themes').click();
  const before=JSON.stringify(network.routes);
  const inks=Object.values(network.routes).map(r=>routeInk(r.color,dark));
  labels();
  return {valid:inks.every(i=>CSS.supports('color',i.color)&&i.opacity>=.84&&i.opacity<=.95)
    &&before===JSON.stringify(network.routes)&&routeInk('#abc',dark).color===routeInk('#aabbcc',dark).color
    &&routeInk('red',dark).opacity<routeInk('#888',dark).opacity,
    count:inks.length,unique:new Set(inks.map(i=>i.color)).size}
 },dark);
 console.log(mobile,dark,report);assert(report.valid);
 await p.waitForTimeout(700);
 if(process.env.PREVIEW)await p.screenshot({path:'../cache/lines-'+mobile+'-'+dark+'.png'});
 }
 assert.deepStrictEqual(errors,[]);
 await p.close()
 }
 }finally{await b.close()}
})()
