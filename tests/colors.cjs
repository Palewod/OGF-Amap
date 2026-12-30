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
  const routes=Object.values(network.routes),inks=routes.map(r=>routeInk(r.color));
  const ctx=document.createElement('canvas').getContext('2d');
  const faithful=inks.every((ink,i)=>{
   ctx.fillStyle=routes[i].color;
   return ink.color===ctx.fillStyle
  });
  const readable=['red','blue','green','orange','#d23a60','#218abb','#000'].every(c=>routeInk(c).text==='#fff')
   &&['yellow','#fc0','#ffd700','#fff'].every(c=>routeInk(c).text==='#000');
  const path=new Path2D();path.moveTo(0,5);path.lineTo(20,5);
  for(const z of [12,19]){
   ctx.clearRect(0,0,20,10);
   strokeTracks(ctx,{runs:[{path,width:3,ink:routeInk('red')}],halo:'#000',z});
   if(ctx.getImageData(10,5,1,1).data.join(',')!=='255,0,0,255')throw Error('route tinted');
  }
  labels();
  return {valid:faithful&&readable&&before===JSON.stringify(network.routes),
    white:inks.filter(i=>i.text==='#fff').length,black:inks.filter(i=>i.text==='#000').length,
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
