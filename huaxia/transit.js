function mapTypeface(tokyo){
 return '"PingFang SC","HarmonyOS Sans SC","HarmonyOS Sans",'+(tokyo?'"Hiragino Sans","Noto Sans JP","Noto Sans SC"':'"PingFang HK","Noto Sans HK","Noto Sans SC","Noto Sans JP"')+',sans-serif'
}
// CSS pixels per service. Smooth the transition between overview and detail.
function routeWidth(z,tram,count){
 const main=z<15?Math.max(.9,3.65*2**((z-15)*.30)):3.65*2**((z-15)*.105);
 return Math.max(.72,main*(tram?.70:1)/Math.sqrt(count))
}
// A stop can be a terminus for one service and an intermediate stop for another.
function stopTier(stop,z,choice){
 const tram=stop.mode==='tram'&&choice==='all';
 if(z>=(stop.iconZoom??=stationZoom(stop.p[1])))return 3;
 if(z>=(tram?14.5:13))return 2;
 if(z>=(tram?13:11.5)&&stop.terminals.some(i=>choice==='all'||i===Number(choice)))return 1;
 return 0
}
// Derive display colours once per source colour and theme. Keep source
// values intact for identifying services that share the same line colour.
const routeInks=[new Map(),new Map()];
let colourParser;
function routeInk(source,dark){
 const cache=routeInks[Number(dark)];
 if(cache.has(source))return cache.get(source);
 // Canvas resolves CSS names and short hex as well as six-digit hex.
 colourParser??=document.createElement('canvas').getContext('2d');
 colourParser.fillStyle='#718096';
 colourParser.fillStyle=source;
 const hex=colourParser.fillStyle;
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const hi=Math.max(...rgb),lo=Math.min(...rgb),mid=(hi+lo)/2;
 const saturation=hi===lo?0:(hi-lo)/(1-Math.abs(2*mid-1));
 // Smoothly compress saturation above 45%, preserving hue and muted colours.
 const excess=Math.max(0,saturation-.45);
 const scale=1-.32*excess/.55;
 const channels=rgb.map(v=>mid+(v-mid)*scale);
 const luma=channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
 // Lift dark strokes on night maps and shade pale strokes on light maps.
 const mix=dark&&luma<.58 ? .78*(.58-luma)/(1-luma):
           !dark&&luma>.55 ? .82*(luma-.55)/luma:0;
 const values=channels.map(v=>Math.round(255*(v*(1-mix)+(dark?mix:0))));
 const linear=values.map(v=>(v/255<=.04045?v/3294.6:((v/255+.055)/1.055)**2.4));
 const light=linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
 const ink={color:'rgb('+values.join(',')+')',text:light>.179?'#101622':'#fff',
  opacity:.95-.10*excess/.55};
 cache.set(source,ink);
 return ink
}

// Clip in ground coordinates before perspective division. A point behind
// the camera can otherwise project to the opposite side of the screen.
function transitClipper(w,h){
 const M=maplibregl.MercatorCoordinate;
 const corner=(x,y)=>M.fromLngLat(map.unproject([x,y]));
 const quad=[corner(-32,-32),corner(w+32,-32),corner(w+32,h+32),corner(-32,h+32)];
 const edges=quad.map((a,i)=>{
  const b=quad[(i+1)%4];
  return p=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
 });
 return coords=>{
  const parts=[];
  let a,part;
  for(let j=0;j<coords.length;j+=2){
   const b=M.fromLngLat([coords[j]/1e6,coords[j+1]/1e6]);
   if(a){
    let lo=0,hi=1;
    for(const distance of edges){
     const u=distance(a),v=distance(b);
     if(u<0&&v<0){hi=-1;break}
     if(u<0)lo=Math.max(lo,u/(u-v));
     if(v<0)hi=Math.min(hi,u/(u-v))
    }
    if(lo<hi){
     const point=t=>{
      const q=new M(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t).toLngLat();
      return [q.lng*1e6,q.lat*1e6]
     };
     if(!part||lo>0){part=lo?point(lo):[coords[j-2],coords[j-1]];parts.push(part)}
     if(hi<1){part.push(...point(hi));part=null}
     else part.push(coords[j],coords[j+1])
    }else part=null
   }
   a=b
  }
  return parts
 }
}
function drawTransit(g,network,choice,X,Y,w,h,z,dark,boxes,seen){
 const {routes,tracks,stops}=network,active=i=>choice==='all'?!['bus','ferry'].includes(routes[i].mode):Number(choice)===i;
 const halo=dark?'#142338':'#f9fcff',ink=dark?'#f5faff':'#162c43';
 g.save();g.lineCap=g.lineJoin='round';
 const runs=[],clip=map.getPitch()>0?transitClipper(w,h):p=>[p];
 for(const track of tracks){
  const ids=track.routes,source=z<10&&track.overview||track.p;
  const lines=ids.filter(active).filter((id,i,a)=>a.findIndex(k=>routes[k].color===routes[id].color)===i);
  if(z<15&&lines.length>2)lines.length=2;
  if(lines.length>4)lines.length=4;
  if(!lines.length)continue;
  for(const p of clip(source)){
   const points=[];
   for(let j=0;j<p.length;j+=2){
    const x=X(p[j],p[j+1]),y=Y(p[j],p[j+1]);
    if(z>=12||j===0||j===p.length-2||Math.hypot(x-points.at(-1)[0],y-points.at(-1)[1])>=1)points.push([x,y])
   }
   if(points.length<2||points.every(p=>p[0]<-24)||points.every(p=>p[0]>w+24)||points.every(p=>p[1]<-24)||points.every(p=>p[1]>h+24))continue;
   // Orient neighbouring tracks alike to keep stripe order stable.
   if(source[0]>source.at(-2))points.reverse();
   lines.forEach((id,i)=>{
    const line=routes[id],tram=line.mode==='tram';
    const width=routeWidth(z,tram,lines.length);
    const shift=(i-(lines.length-1)/2)*width;
    const path=new Path2D();
    points.forEach(([x,y],j)=>{
     const a=points[j-1]||points[j],b=points[j+1]||points[j],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
     const u=x-dy/len*shift,v=y+dx/len*shift;
     if(j)path.lineTo(u,v);else path.moveTo(u,v)
    });
    runs.push({path,width,ink:routeInk(line.color,dark),tram,id})
   })
  }
 }
 runs.sort((a,b)=>Number(a.tram)-Number(b.tram)||a.id-b.id);
 for(const border of [true,false])for(const run of runs){
  g.lineWidth=run.width+(border?Math.min(1.1,run.width*.35):0);g.strokeStyle=border?halo:run.ink.color;
  g.globalAlpha=border ? .40 : run.ink.opacity*(1-.29*Math.min(1,Math.max(0,z-18)));g.stroke(run.path)
 }
 g.globalAlpha=1;
 const factor=Math.max(.88,symbolScale(z)),startBox=boxes.length;
 g.scale(factor,factor);w/=factor;h/=factor;
 const pins=stops.filter(s=>(choice==='all'&&!['bus','ferry'].includes(s.mode)||s.routes.some(active))&&stopTier(s,z,choice))
  .sort((a,b)=>Number(a.mode==='tram')-Number(b.mode==='tram')||b.routes.length-a.routes.length);
 const labels=[];
 for(const stop of pins){
  const tier=stopTier(stop,z,choice),small=tier<3;
  const px=X(...stop.p)/factor,py=Y(...stop.p)/factor,tram=stop.mode==='tram';
  if(px<0||px>w||py<0||py>h)continue;
  const candidates=(tier===1?stop.terminals:stop.routes).filter(active).map(i=>routes[i]);
  const line=candidates.find(l=>l.ref&&l.ref.length<=5)||candidates[0]||{color:'#377de1',ref:''};
  let x=px,y=py;
  if(!small){
   const clampX=v=>Math.min(w-12,Math.max(12,v)),clampY=v=>Math.min(h-12,Math.max(12,v));
   x=clampX(px);y=clampY(py);
   for(let k=0;k<64;k++){
    if(!labels.some(o=>Math.abs(o.x-x)<23&&Math.abs(o.y-y)<23)&&x>=10&&x<w-10&&y>=10&&y<h-10)break;
    const angle=k*Math.PI/4,radius=25*(1+(k>>3));
    x=clampX(px+Math.cos(angle)*radius);y=clampY(py+Math.sin(angle)*radius)
   }
   if(x!==px||y!==py){g.strokeStyle=dark?'#abcbfa':'#456ba7';g.lineWidth=1.2;g.beginPath();g.moveTo(px,py);g.lineTo(x,y);g.stroke()}
  }
  labels.push({x,y,stop,line,tram,small})
 }
 for(const {x,y,stop,line,tram,small} of labels){
  if(small){
   g.fillStyle=routeInk(line.color,dark).color;g.strokeStyle=halo;g.lineWidth=1.3;g.beginPath();g.arc(x,y,tram?3.2:4.6,0,Math.PI*2);g.fill();g.stroke()
  }else stationIcon(g,x,y,stop.mode,tram?20:23)
 }
 for(const {x,y,stop,line,tram,small} of labels){
  const name=stop.name,ref=tram?stop.ref:line.ref;
  if(!name||small&&seen.has(name))continue;
  g.font=(tram?'500 12':small?'600 14':'600 16')+'px '+mapTypeface(network.tokyo);
  const half=g.measureText(name).width/2+5;
  const badge=!small&&ref&&ref.length<=5,gap=small?7:14;
  const positions=[[x,y+17],[x,y-17],[x+gap+half,y-(badge?7:0)],[x-gap-half,y-(badge?7:0)]];
  for(const [u,v] of small?positions:[...positions.slice(2),[x,y+23],[x,y-(badge?39:23)]]){
   const side=u>x?1:-1;
   if(u-half<0||u+half>w||v<10||v>h-(badge?27:10)||boxes.some(([a,b,c])=>Math.abs(a-u)<c+half&&Math.abs(b-v)<21))continue;
   if(labels.some(o=>o.stop!==stop&&Math.abs(o.x-u)<half+(o.small?4:10)&&Math.abs(o.y-v)<(badge?24:13)))continue;
   boxes.push([u,v,half]);if(badge)boxes.push([u,v+19,half]);
   seen.add(name);g.strokeStyle=halo;g.lineWidth=3.5;g.fillStyle=dark?'#edf5ff':'#404a57';g.strokeText(name,u,v);g.fillText(name,u,v);
   if(badge){
    g.font='600 10px '+mapTypeface(network.tokyo);const bw=g.measureText(ref).width+10,bx=u===x?u:u+side*(bw/2-half+4);
    g.fillStyle=routeInk(line.color,dark).color;g.beginPath();g.roundRect(bx-bw/2,v+11,bw,15,3);g.fill();
    g.fillStyle=routeInk(line.color,dark).text;g.fillText(ref,bx,v+19)
   }
   break
  }
 }
 for(const pin of labels)boxes.push([pin.x,pin.y,pin.small?5:11]);
 for(let i=startBox;i<boxes.length;i++)boxes[i]=boxes[i].map(n=>n*factor);
 g.restore()
}

