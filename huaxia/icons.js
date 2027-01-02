function stationIcon(g,x,y,mode,size,road=false){
 if(mode==='bus'||mode==='ferry')return poiIcon(g,x,y,size,poiStyles[mode]);
 g.save();g.translate(x,y);g.scale(size/24,size/24);
 const ink='#1678ed';
 g.fillStyle=ink;g.strokeStyle='#f5f7fa';g.lineWidth=1.5;
 function rect(a,b,w,h,r){g.beginPath();g.roundRect(a,b,w,h,r);g.fill()}
 g.beginPath();g.arc(0,0,road?11.5:11,0,2*Math.PI);g.fill();if(!road)g.stroke();
 g.fillStyle=g.strokeStyle='#fff';g.lineCap=g.lineJoin='round';g.lineWidth=1.45;
 function line(...pts){g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.stroke()}
 if(mode==='subway'){
  // Vector M stays identical across fonts and pixel densities.
  g.lineWidth=2;g.lineCap='butt';
  line(-4.9,5.5,-4.9,-5,0,2.6,4.9,-5,4.9,5.5);
  g.restore();return
 }
 if(mode==='tram'||mode==='light_rail'){
  // Streetcar with a diamond collector vs. a low-floor articulated side view.
  g.lineWidth=1.35;
  if(mode==='tram'){
   line(0,-9,3.3,-7,0,-5,-3.3,-7,0,-9);
   rect(-5.5,-5,11,10,2);
   line(-2.3,5,-5,8);line(2.3,5,5,8);
   g.fillStyle=ink;rect(-4.2,-3.6,8.4,4.7,1);rect(-3.9,2.2,2,1.6,.6);rect(1.9,2.2,2,1.6,.6)
  }else{
   line(-1,-4,2,-7,5,-7);line(-6.5,6,6.5,6);
   g.beginPath();g.moveTo(-8,3.5);g.lineTo(-8,-4);g.lineTo(4,-4);g.quadraticCurveTo(6,-4,8,2);g.lineTo(7,3.5);g.fill();
   g.fillStyle=ink;rect(-7,-2.8,3.2,3,.4);rect(-2.6,-2.8,3,3,.4);rect(1.6,-2.8,3.5,3,.6)
  }
  g.restore();return
 }
 const mono=mode==='monorail';
 if(!mono){line(-2,4,-4.8,7.2);line(2,4,4.8,7.2);line(-3,5.8,3,5.8)}
 else{rect(-1.35,3.5,2.7,4.4,.5);line(-2,7.5,2,7.5)}
 const top=-6.4;
 rect(-5,top,10,4.6-top,mono?3.8:2.1);
 g.fillStyle=ink;rect(-3.8,top+1.9,7.6,-top-1.8,mono?1.9:1);
 if(!mono)rect(-1.7,top+.6,3.4,.75,.3);
 for(const a of [-3.1,3.1])rect(a-.85,2,1.7,1,.45);
 if(mono)rect(-2.35,2.3,4.7,2.5,.7)
 g.restore()
}

// Minimum zoom, disc, dark / light label ink, and a white 24-unit pictogram.
const poiStyles={
 airport:[12,'#397cc4','#9ed1ff','#2765a2','M3 7l2-2 7 3 5-5q4-2 3 2l-5 6 3 7-2 2-5-6-4 4v3l-2-2-2-2h3l3-5Z'],
 hospital:[13.5,'#d95768','#ffacb7','#b73b4d','M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z'],
 museum:[14,'#a78a58','#f2d39a','#876428','M3 9l9-5 9 5H3Zm3 2v6m6-6v6m6-6v6M3 20h18'],
 park:[14,'#3c9d72','#83dbac','#217b51','M8 20v-5m0 1C2 17 2 11 5 10 4 6 11 5 11 10c4 2 2 6-3 6Zm6-10 2-3 5 8h-2l3 5h-7m1 0v4'],
 school:[14.5,'#6c82a0','#c1d7f1','#46627c','M2 9l10-5 10 5-10 5L2 9Zm4 3v4q6 6 12 0v-4m3-2v5'],
 sight:[14.5,'#ac8656','#f7cd9d','#895c2e','M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3L7.5 14 3 9.6l6.2-.9Z'],
 ferry:[14.5,'#1678ed','#d5dfec','#485563','M6 10V6h12v4M12 6V3M4 15l-1-3 9-3 9 3-1 3M3 19q2 2 5 0t5 0 5 0h2'],
 hotel:[15,'#9263ad','#e0bafa','#794d91','M3 20v-7q0-2 2-2h14q2 0 2 2v7M3 17h18M5 11V6q0-1 2-1h10q2 0 2 1v5m-7-6v6'],
 theatre:[15,'#ae6c98','#f4b4d9','#904875','M3 6h18v12H3ZM7 6v12M17 6v12M3 10h4m10 0h4M3 14h4m10 0h4'],
 library:[15,'#a78a58','#f2d39a','#876428','M12 7Q8 4 3 5v13q5-1 9 2 4-3 9-2V5q-5-1-9 2v13'],
 sport:[15.5,'#349a9a','#8bdcda','#247677','M3 10v4m3-7v10m3-8v6m0-3h6m0-3v6m3-8v10m3-7v4'],
 fuel:[15.5,'#6c7789','#c3d2e7','#4d5b6e','M3 20h12M5 20V5q0-1 1-1h6q1 0 1 1v15M5 10h8m0 2h2q2 0 2 2v2q0 4 3 2V9l-4-4'],
 bus:[15.5,'#1678ed','#d5dfec','#485563','M5 16V7Q5 4 8 4h8q3 0 3 3v9q0 2-2 2H7q-2 0-2-2ZM5 11h14m-12 7v2m10-2v2M8 15h.3m7.4 0h.3M3 9v2m18-2v2'],
 food:[16,'#e58b36','#ffb574','#af591e','M4 4v6q0 2 3 2t3-2V4M7 4v16M19 20V4q-5 1-5 9h5'],
 coffee:[16,'#ad794e','#f4be8a','#89532f','M4 9h12v7q0 4-4 4H8q-4 0-4-4ZM16 10h2q6 3 0 6h-2M6 4v2m4-2v2m4-2v2'],
 shop:[16,'#9b62bd','#ddb0fa','#824fa5','M4 10q0-2 2-2h12q2 0 2 2v8q0 2-2 2H6q-2 0-2-2ZM8 8a4 4 0 0 1 8 0'],
 bar:[16.5,'#b16e71','#ffb2ae','#924c53','M4 5h16l-8 9ZM12 14v6m-4 0h8M8 9h8'],
 bank:[16.5,'#598f8a','#a1d9d3','#32766e','M16 7q-7-4-8 1 0 3 4 4t4 4q-1 5-9 1M12 3v18'],
 office:[17,'#778598','#ccd7e7','#56677c','M5 20V4h14v16H5ZM9 8h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1'],
 post:[17,'#5188ae','#b3ddff','#33688c','M3 6h18v13H3ZM3 7l9 7 9-7'],
 parking:[17,'#6186ac','#badbf8','#426989','M8 20V4h6a5 5 0 0 1 0 10H8'],
 toilet:[18,'#758397','#d1deed','#536680','M7 5h.1M17 5h.1M4 15V9h6v6M7 10v10m10 0v-5m-3 0 2-6h2l2 6Z']
};
poiStyles.medical=[16,...poiStyles.hospital.slice(1)];
const poiGlyphs=new Map();
function poiIcon(g,x,y,size,style){
 const path=style[4];
 if(!poiGlyphs.has(path))poiGlyphs.set(path,new Path2D(path));
 g.save();g.translate(x,y);g.scale(size/24,size/24);
 g.beginPath();g.arc(0,0,11.5,0,Math.PI*2);g.fillStyle=style[1];g.fill();
 g.strokeStyle='#fff';g.lineWidth=2.25;g.lineCap=g.lineJoin='round';g.scale(.76,.76);g.translate(-12,-12);g.stroke(poiGlyphs.get(path));g.restore()
}
// 150 m spans about 108 CSS pixels on the reference phone (3x).
function stationZoom(latE6){
 return Math.log2(40075016.686*Math.cos(latE6*Math.PI/180e6)*108/(512*150))
}
const logoImages=new Map();
// Uploaded marks are trimmed to their ink bounds. Sample once per decode
// so transparent artwork clears the mask and solid backgrounds stay full bleed.
function needsLogoInset(image){
 const sample=document.createElement('canvas');
 sample.width=sample.height=12;
 const ctx=sample.getContext('2d');
 ctx.drawImage(image,0,0,12,12);
 const pixels=ctx.getImageData(0,0,12,12).data;
 return [0,11,132,143].some(i=>pixels[4*i+3]<245)
}
function drawLogo(g,key,x,y,size,rail){
 if(!key)return false;
 let image=logoImages.get(key);
 if(!image){
  image=new Image(64,64);logoImages.set(key,image);
  image.onload=()=>{
   if(key.startsWith('user-'))image.inset=needsLogoInset(image);
   labels()
  };
  image.onerror=()=>{setTimeout(()=>{if(logoImages.get(key)===image)logoImages.delete(key)},30000)};
  if(logoImages.size>96)logoImages.delete(logoImages.keys().next().value);
  const src=key.startsWith('user-')?userMarks.src(key):'logos/'+encodeURIComponent(key)+'.svg?v=m11';
  if(src)image.src=src
 }
 if(!image.complete||!image.naturalWidth)return false;
 const r=size/2;
 g.save();g.translate(x,y);g.beginPath();
 if(rail)g.roundRect(-r,-r,size,size,r*.46);
 else g.arc(0,0,r,0,Math.PI*2);
 g.fillStyle='#fff';g.fill();
 g.strokeStyle=theme==='dark'?'#111e33':'#fff';g.lineWidth=rail?3.6:3;g.stroke();
 // Restore the inner half of the stroke as a white backing.
 if(image.inset)g.fill();
 const side=image.inset?size*(rail ? .78 : .69):size;
 g.clip();g.drawImage(image,-side/2,-side/2,side,side);
 g.restore();return true
}
// Both layers use the same screen-space sizes, including branded stops.
const poiDiameter=z=>iconSize*Math.max(.9,Math.min(1.35,symbolScale(z)));
const stopDiameter=size=>size*18/16;
function iconSpan(stop,size){
 return (stop.icons?stop.icons.length-1:0)*(size+4)
}
function drawStopIcons(g,stop,x,y,size,road){
 const marks=stop.icons,rail=stop.mode!=='bus'&&stop.mode!=='ferry';
 x-=iconSpan(stop,size)/2;
 for(let j=0;j<(marks?.length||1);j++,x+=size+4){
  const mark=marks?marks[j]:stop.logo;
  const generic=mark?.startsWith('@');
  if(generic||!drawLogo(g,mark,x,y,size,rail)){
   const mode=generic?mark.slice(1):stop.mode;
   stationIcon(g,x,y,mode,size,road)
  }
 }
}
function groupDot(g,x,y,size){
 g.save();g.fillStyle='#fff';g.strokeStyle='#152439';g.lineWidth=1.8;
 g.beginPath();g.arc(x,y,size*.2,0,2*Math.PI);g.fill();g.stroke();g.restore()
}


function drawPier(g,s){
 g.beginPath();g.arc(s.x,s.y,s.size/2,0,Math.PI*2);
 g.fillStyle=s.color;g.fill();g.strokeStyle=s.rim;g.lineWidth=1;g.stroke()
}
function drawPlaceIcon(g,s){
 if(s.stop?.members)return groupDot(g,s.x,s.y,s.size);
 if(s.mode)return drawStopIcons(g,s.stop,s.x,s.y,s.size,true);
 if(!drawLogo(g,s.logo,s.x,s.y,s.size,false))poiIcon(g,s.x,s.y,s.size,s.style)
}
function poiRenderer(network){
 const brands=(network.branded||[]).map(([id,a,b,name,logo])=>({key:'brand/'+id,a,b,name,logo,style:poiStyles.office,min:15.5}));
 // Suppress duplicate vector-tile pins for stops already in the packet.
 const byName=new Map();
 for(const stop of network.stops){
  if(stop.mode!=='bus'&&stop.mode!=='ferry')continue;
  const key=stop.mode+'/'+stop.name;
  if(!byName.has(key))byName.set(key,[]);
  byName.get(key).push(stop)
 }
 const byBrand=new Map();
 for(const pin of brands){
  if(!byBrand.has(pin.name))byBrand.set(pin.name,[]);
  byBrand.get(pin.name).push(pin)
 }
 const rows=(network.pois||[]).filter(([kind,a,b,name])=>{
  if(kind==='park'&&!name?.trim())return false;
  if(kind==='bus'||kind==='ferry'){
   if(!name?.trim()||byName.get(kind+'/'+name)?.some(s=>Math.hypot(s.p[0]-a,s.p[1]-b)<300))return false
  }
  return !byBrand.get(name)?.some(p=>Math.hypot(p.a-a,p.b-b)<300)
 }).map(([kind,a,b,name])=>{
  const style=poiStyles[kind],min=style[0]+(!name&&kind!=='bus'?1:0);
  return {kind,a,b,name,style,min:kind==='ferry'&&transitMode?12:min}
 }).sort((a,b)=>a.min-b.min||Number(!a.name)-Number(!b.name));
 // Road markers share the POI grid and the rail detail scale.
 const markers=brands.slice();
 for(const stop of network.stops){
  const [a,b]=stop.p,mode=stop.mode;
  if(!transitMode||mode==='bus'||mode==='ferry')
   markers.push({a,b,stop,name:stop.name,mode,style:poiStyles[mode]||poiStyles.bus,min:mode==='bus'?15.5:mode==='ferry'?(transitMode?12:14.5):Math.min(splitZoom,stationZoom(b))})
 }
 const merged=new Set();
 for(const stop of network.groups||[]){
  if(!stop.members||transitMode&&!['bus','ferry'].includes(stop.mode))continue;
  for(const s of stop.members)merged.add(s);
  const [a,b]=stop.p;
  markers.push({a,b,stop,name:stop.name,mode:stop.mode,style:poiStyles[stop.mode]||poiStyles.bus,min:stop.mode==='bus'?15.5:transitMode&&stop.mode==='ferry'?12:14})
 }
 const byZoom=(a,b)=>a.min-b.min||Number(!!b.stop)-Number(!!a.stop)||Number(!a.name)-Number(!b.name);
 const all=markers.length?markers.concat(rows).sort(byZoom):rows;
 return function(g,X,Y,w,h,z,dark,boxes,seen,l,r,b,t,road=false,tilt=0){
  if(z<12)return;
  const base=poiDiameter(z),station=stopDiameter(base);
  const spacing=z<16?66:z<17?54:z<18?46:34;
  const cells=new Map(),pins=[];
  function nearby(x,y){
   const i=Math.floor(x/spacing),j=Math.floor(y/spacing);
   for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
    const pin=cells.get(a*10000+b);
    if(pin&&Math.abs(pin.x-x)<spacing&&Math.abs(pin.y-y)<spacing)return true
   }
   return false
  }
  g.save();g.font='600 '+Math.min(14,Math.max(12,12*symbolScale(z)))+'px '+mapTypeface(network.tokyo);
  g.strokeStyle=dark?'#1c2a40':'#fffefa';g.lineWidth=3;g.lineJoin='round';
  for(const p of all){
   if(p.min>z)break;
   if(z<splitZoom?merged.has(p.stop):p.stop?.members)continue;
   if(p.a<l||p.a>r||p.b<b||p.b>t)continue;
   const x=X(p.a,p.b),y=Y(p.a,p.b);
   if(y<h*tilt*.64)continue;
   const pier=transitMode&&(p.mode||p.kind)==='ferry'&&(z<15||p.stop?.members);
   const size=pier?Math.max(4.8,base*.34):p.mode||p.kind==='bus'||p.kind==='ferry'?station:base;
   const half=pier?size/2:p.stop?.members?size*.2+1:size/2;
   const extent=half+(!pier&&p.mode?iconSpan(p.stop,size)/2:0);
   if(x<extent||x>w-extent||y<half||y>h-half||(!p.mode&&!p.logo&&nearby(x,y)))continue;
   if(boxes.some(([u,v,k])=>Math.abs(v-y)<half+Math.max(13,station/2)&&Math.abs(u-x)<extent+k+3))continue;
   const pin={x,y,p,extent,half,pier};
   cells.set(Math.floor(x/spacing)*10000+Math.floor(y/spacing),pin);
   pins.push(pin);boxes.push([x,y,extent+2]);
   if(p.kind==='bus'||p.kind==='ferry')p.stop??={p:[p.a,p.b],mode:p.kind,name:p.name};
   p.key??='poi/'+(p.stop?.id||p.kind+'/'+Math.round(p.a)+'/'+Math.round(p.b));
   const s=placeSymbol(p.key+(pier?'/pier':''),pier?drawPier:drawPlaceIcon,p.a/1e6,p.b/1e6,x,y);
   if(pier){s.color=dark?'#4ba8db':'#2188bd';s.rim=dark?'#16293d':'#fff'}
   s.logo=p.logo||p.stop?.logo;s.mode=p.mode;s.style=p.style;s.size=size;
   s.stop=p.stop;s.hitWidth=Math.max(16,extent);s.hitHeight=Math.max(16,half)
  }
  for(const {x,y,p,extent,half,pier} of pins){
   if(!p.name||!p.mode&&seen.has(p.name))continue;
   const k=g.measureText(p.name).width/2+3;
   if(k>Math.min(w/2,120))continue;
   const off=k+extent+3;
   for(const [u,v] of pier?[[x,y+half+12],[x,y-half-12],[x+off,y],[x-off,y]]:[[x+off,y],[x-off,y],[x,y+half+12],[x,y-half-12]]){
    if(u<k||u>w-k||v<10||v>h-10)continue;
    if(boxes.some(([a,b,c])=>!(pier&&a===x&&b===y)&&Math.abs(a-u)<k+c&&Math.abs(b-v)<Math.max(19,station/2+10)))continue;
    const slot=u>x?'r':u<x?'l':v>y?'b':'t';
    const s=placeSymbol(p.key+'/'+slot,drawName,p.a/1e6,p.b/1e6,x,y,u,v);
    s.stop=p.stop;s.hitWidth=k;s.hitHeight=10;
    s.font=g.font;s.name=p.name;s.outline=3;s.halo=g.strokeStyle;s.color=p.style[dark?2:3];
    boxes.push([u,v,k]);seen.add(p.name);break
   }
  }
  g.restore()
 }
}
