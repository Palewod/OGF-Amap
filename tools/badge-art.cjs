// Rebuild the OGAP route-number artwork using a locally installed MiSans Demibold.
// Run from the project root with Node, Playwright, Chrome and sharp available.
const {chromium}=require('playwright'),sharp=require('sharp');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage();
  const {png,letters}=await page.evaluate(async()=>{
   const font=new FontFace('BadgeArt','local("MiSans Demibold"),local("MiSans-Demibold")');
   document.fonts.add(await font.load());
   const c=document.createElement('canvas');
   c.width=c.height=8*80;
   const g=c.getContext('2d',{willReadFrequently:true});
   g.font='72px BadgeArt';g.fillStyle='#fff';
   const chars='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',letters={};
   for(let i=0;i<chars.length;i++){
    const ch=chars[i],x=i%8*80,y=Math.floor(i/8)*80,t=g.measureText(ch);
    const ox=Math.round(x+40+(t.actualBoundingBoxLeft-t.actualBoundingBoxRight)/2);
    const oy=Math.round(y+40+(t.actualBoundingBoxAscent-t.actualBoundingBoxDescent)/2);
    g.fillText(ch,ox,oy);
    const data=g.getImageData(x,y,80,80).data;
    let l=80,r=0,top=80,bottom=0;
    for(let j=0;j<6400;j++)if(data[j*4+3]){
     const u=j%80,v=Math.floor(j/80);
     l=Math.min(l,u);r=Math.max(r,u);top=Math.min(top,v);bottom=Math.max(bottom,v)
    }
    if(l<2||top<2||r>77||bottom>77||r<l)throw Error('Unexpected artwork bounds for '+ch);
    letters[ch]=[x+l,y+top,r-l+1,bottom-top+1,x+l-ox,y+top-oy,Math.round(t.width*100)/100]
   }
   return {png:c.toDataURL().split(',')[1],letters}
  });
  const image=await sharp(Buffer.from(png,'base64')).webp({lossless:true,effort:6}).toBuffer();
  const out={credit:'OGAP route badges drawn with MiSans Demibold by Xiaomi',letters,image:'data:image/webp;base64,'+image.toString('base64')};
  fs.writeFileSync(path.join(__dirname,'../huaxia/badge-art.json'),JSON.stringify(out)+'\n');
  console.log(Object.keys(letters).length,'characters,',image.length,'image bytes')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
