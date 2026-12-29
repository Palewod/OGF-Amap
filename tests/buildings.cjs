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
 await p.waitForFunction(()=>typeof map!=='undefined'&&map.getLayer('hx-buildings')&&map.queryRenderedFeatures({layers:['hx-buildings']}).length>0,null,{timeout:20000}).catch(()=>{});
 for(const mode of ['sea','flat','detail']){
 if(mode==='flat')await p.evaluate(()=>{map.jumpTo({pitch:0});changeLayer(false);document.querySelector('#themes').click()});
 if(mode==='detail')await p.evaluate(()=>map.jumpTo({center:[155.83534,9.52911],zoom:16.2,pitch:48}));
 await p.waitForTimeout(1800);
 const counts=await p.evaluate(()=>['hx-buildings','building-3d'].map(id=>map.queryRenderedFeatures({layers:[id]}).length).concat([map.getFilter('hx-buildings')?.[1]?.[2]?.[1]?.length||0]));
 console.log(mobile,mode,counts,errors.slice(0,2));assert(counts[mode==='detail'?1:0]>0)
 }
 await p.close()
 }
 }finally{await b.close()}
})()
