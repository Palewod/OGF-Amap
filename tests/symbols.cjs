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
 for(const [name,lng,lat,zoom] of [['line',141.890595,24.11744,15.6],['number',157.552,11.489,18.3],['numberLong',145.05623,17.93673,17],['arrow',152.9499,15.44009,18],['far',141.890595,24.11744,13.5]]){
  await page.evaluate(([lng,lat,zoom])=>map.jumpTo({center:[lng,lat],zoom}),[lng,lat,zoom]);
  await page.waitForFunction(k=>typeof placedLabels!=='undefined'&&(k==='far'?network.tracks.length&&!network.exits?.length:k==='line'?placedLabels.some(s=>s.draw===drawRouteBadge):placedLabels.some(s=>s.draw===drawExit&&!!s.ref===(k.startsWith('number')))),name,{timeout:14000});
  await page.waitForTimeout(800);
  const [badges,exits]=await page.evaluate(()=>[drawRouteBadge,drawExit].map(f=>placedLabels.filter(s=>s.draw===f).map(s=>s.ref)));
  console.log(name,badges,exits);
  if(name==='line')assert(badges.length&&!exits.length);
  if(name==='far')assert(!badges.length&&!exits.length);
  if(name==='number')assert(exits.some(Boolean));
  if(name==='numberLong'){
   assert(exits.includes('22B'));
   assert(await page.evaluate(()=>placedLabels.filter(s=>s.draw===drawExit&&s.ref).every(s=>s.r*2<iconSize&&s.half*2>=s.metrics.width+4)));
  }
  if(name==='arrow')assert(exits.includes(''));
  if(process.env.PREVIEW)await page.screenshot({path:dir+'/'+name+'.png',scale:'css'})
 }
 // Check actual rasterized ink at high DPI, including asymmetric glyphs.
 const offsets=await page.evaluate(()=>['GX','1','22B','41'].map(ref=>{
  const canvas=document.createElement('canvas');canvas.width=240;canvas.height=120;
  const g=canvas.getContext('2d');g.scale(4,4);
  g.textAlign='center';g.textBaseline='middle';g.font='700 10px '+mapTypeface(false);
  badgeText(g,{ref,font:g.font,metrics:measureBadge(g,ref)},30,15);
  const pixels=g.getImageData(0,0,240,120).data;
  let top=120,bottom=-1,left=240,right=-1;
  for(let i=0;i<240*120;i++)if(pixels[i*4+3]>80){
   const x=i%240,y=Math.floor(i/240);
   top=Math.min(top,y);bottom=Math.max(bottom,y);left=Math.min(left,x);right=Math.max(right,x)
  }
  return [ref,bottom>=top,(left+right+1-240)/8,(top+bottom+1-120)/8]
 }));
 console.log('ink center offsets',offsets);
 for(const [ref,visible,x,y] of offsets)assert(visible&&Math.abs(x)<=.75&&Math.abs(y)<=.75,ref);
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
