const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:390,height:800},isMobile:true,deviceScaleFactor:3,hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let requests=0,offline=false;
  await page.route('https://test.local/**',r=>{
   const pathname=new URL(r.request().url()).pathname;
   if(pathname.endsWith('/badge-art.json')){
    requests++;
    if(offline)return r.abort()
   }
   return r.fulfill({path:path.join(__dirname,'..',pathname)})
  });
  await page.goto('https://test.local/huaxia/badges.html');
  assert(await page.evaluate(()=>loadBadgeArt()));
  const result=await page.evaluate(()=>{
   const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
   canvas.width=canvas.height=128;g.translate(64,64);g.scale(6,6);
   for(const style of [...badgeStyles.values(),undefined]){
    for(const ref of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'){
     const number=routeLayout(g,ref,style);
     if(number.half!==9||number.pieces?.length!==1)return 'layout '+ref;
     g.clearRect(-11,-11,22,22);
     drawRouteBadge(g,{x:0,y:0,ref,number,style,ink:routeInk('#fa941b')});
     const data=g.getImageData(0,0,128,128).data;
     let l=128,r=0,t=128,b=0;
     for(let i=0;i<data.length;i+=4){
      if(data[i+3]<240||(style?.outline?data[i]>80:data[i+2]<160))continue;
      const x=i/4%128,y=Math.floor(i/512);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
     }
     if(r<=l||b<=t||Math.abs(l+r-127)>4||Math.abs(t+b-127)>4)return 'centering '+ref
    }
    const long=routeLayout(g,'ABCD1234',style);
    if(long.half<=9||long.pieces.length!==8||long.width>=2*long.half)return 'long';
    if(routeLayout(g,'A-1',style).pieces)return 'fallback'
   }
   if(routeInk('#ffff00').text!=='#000')return 'yellow';
   if(document.documentElement.scrollWidth>innerWidth)return 'overflow';
   return 'ok'
  });
  assert.equal(result,'ok');
  assert.equal(requests,1);
  offline=true;
  await page.reload();
  assert.equal(await page.evaluate(()=>loadBadgeArt()),false);
  assert(await page.evaluate(()=>!!routeLayout(document.querySelector('canvas').getContext('2d'),'G').metrics));
  assert.deepEqual(errors,[]);
  console.log('62 characters x 6 styles, centering, long refs, single request and offline fallback passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
