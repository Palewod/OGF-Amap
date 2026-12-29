const {chromium}=require('playwright'),assert=require('node:assert'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 for(const mobile of [false,true]){
 const p=await b.newPage({viewport:mobile?{width:402,height:758}:{width:1894,height:947},deviceScaleFactor:mobile?3:1,isMobile:mobile,hasTouch:mobile});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.route('https://test.local/**',r=>r.fulfill({path:path.join(__dirname,'..',new URL(r.request().url()).pathname)}));
 await p.route('https://ogfvector.infinatio.us/**',r=>r.fulfill({status:204}));
 await p.goto((process.argv[2]||'https://test.local/index.html')+'?layer=transit#16.2/9.52911/155.83534');
 await p.waitForFunction(()=>typeof network!=='undefined'&&network.tracks.length);
 const result=await p.evaluate(()=>{
 const data=[],proto=Path2D.prototype;
 let max=0,n=0,across=0;
 for(const k of ['moveTo','lineTo']){
  const orig=proto[k];
  proto[k]=function(x,y){
   if(k==='lineTo'&&this.last){
    const [a,b]=this.last;
    if(Math.min(b,y)<0&&Math.max(b,y)>innerHeight)across++;
    max=Math.max(max,Math.hypot(x-a,y-b));n++
   }
   this.last=[x,y];return orig.call(this,x,y)
  }
 }
 for(const bearing of [0,65,180])for(const pitch of [0,15,30,40,45,48,60,30,0]){
  map.jumpTo({pitch,bearing});n=0;max=0;across=0;paintLabels();
  data.push([bearing,pitch,n,Math.round(max),across])
 }
 return data
 });
 console.log(mobile?'mobile':'desktop',result.filter(a=>a[0]===0&&a[1]===48),Math.max(...result.map(a=>a[3])),errors);
 assert(!errors.length&&result.every(a=>a[2]>0&&(a[1]===0||a[3]<500&&a[4]===0)),'unexpected projected line');
 await p.close()
 }
 }finally{await b.close()}
})()

