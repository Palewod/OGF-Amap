function mapTypeface(tokyo){
 return '"PingFang SC","HarmonyOS Sans SC","HarmonyOS Sans",'+(tokyo?'"Hiragino Sans","Noto Sans JP","Noto Sans SC"':'"PingFang HK","Noto Sans HK","Noto Sans SC","Noto Sans JP"')+',sans-serif'
}
// CSS pixels per service. Smooth the transition between overview and detail.
function routeWidth(z,tram,count){
 const main=z<15?Math.max(.9,3.65*2**((z-15)*.30)):3.65*2**((z-15)*.105);
 return Math.max(.55,main*.5*(tram?.70:1)/Math.sqrt(count))
}
// A stop can be a terminus for one service and an intermediate stop for another.
function stopTier(stop,z){
 const tram=stop.mode==='tram';
 if(z>=((tram||stop.mode==='light_rail')?15:(stop.iconZoom??=stationZoom(stop.p[1]))))return 3;
 if(z>=(tram?14.5:13))return 2;
 if(z>=(tram?13:11.5)&&stop.terminals.length)return 1;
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
function strokeTracks(g,{runs,halo,z}){
 g.save();g.lineCap=g.lineJoin='round';
 for(const border of [true,false])for(const run of runs){
  g.lineWidth=run.width+(border?Math.min(1.1,run.width*.35):0);g.strokeStyle=border?halo:run.ink.color;
  g.globalAlpha=border ? .40 : run.ink.opacity*(1-.29*Math.min(1,Math.max(0,z-18)));g.stroke(run.path)
 }
 g.restore()
}
function drawRailMarker(g,s){
 g.save();g.translate(s.x,s.y);g.scale(s.factor,s.factor);
 if(s.dx||s.dy){
  g.strokeStyle=s.leader;g.lineWidth=1.2;g.beginPath();
  g.moveTo(-s.dx/s.factor,-s.dy/s.factor);g.lineTo(0,0);g.stroke()
 }
 if(s.small){
  g.fillStyle='#f8fafc';g.strokeStyle='#172335';g.lineWidth=1.8;
  g.beginPath();g.arc(0,0,s.tram?2.9:3.6,0,Math.PI*2);g.fill();g.stroke()
 }else stationIcon(g,0,0,s.stop.mode,s.tram?15:17);
 g.restore()
}
function drawRailName(g,s){
 g.save();g.translate(s.x,s.y);g.scale(s.factor,s.factor);
 g.font=s.font;g.strokeStyle=s.halo;g.lineWidth=3.5;g.fillStyle=s.color;
 g.strokeText(s.name,0,0);g.fillText(s.name,0,0);
 g.restore()
}
// Candidate anchors lie on visible segments. Do not repeat a service on
// its return track, or allow a badge to cover a station or an exit.
function routeAnchors(out,points,track,services,routes,w,h,dark){
 for(let j=1;j<points.length;j++){
  const [x,y]=points[j-1],[u,v]=points[j],dx=u-x,dy=v-y;
  if(Math.max(x,u)<16||Math.max(y,v)<16||Math.min(x,u)>w-16||Math.min(y,v)>h-16)continue;
  const len=Math.hypot(dx,dy);
  if(len<.01)continue;
  const count=Math.min(64,Math.max(1,Math.ceil(len/200)));
  for(let k=0;k<count;k++){
   const t=(k+.5)/count,a=x+dx*t,b=y+dy*t;
   if(a<24||a>w-24||b<18||b>h-18)continue;
   for(const id of services){
    const line=routes[id],ref=line.ref?.trim();
    if(!ref||ref.length>8)continue;
    out.push({x:a,y:b,ref,color:line.color,key:'line/'+track.id+'/'+id+'/'+j+'/'+k,
     score:Math.hypot(a-w/2,b-h/2)-Math.min(len,80)*.3,dark})
   }
  }
 }
}
// Center the visible ink, independent of the platform font's line box.
const badgeMetrics=new Map();
function measureBadge(g,ref){
 const key=g.font+'|'+ref;
 let m=badgeMetrics.get(key);
 if(m)return m;
 const t=g.measureText(ref);
 const w=t.actualBoundingBoxLeft+t.actualBoundingBoxRight;
 m={width:Math.max(t.width,w||0),
    dx:(t.actualBoundingBoxLeft-t.actualBoundingBoxRight)/2||0,
    dy:(t.actualBoundingBoxAscent-t.actualBoundingBoxDescent)/2||0};
 if(badgeMetrics.size>=256)badgeMetrics.clear();
 badgeMetrics.set(key,m);
 return m
}
function badgeText(g,s,x,y){
 g.font=s.font;g.textAlign='center';g.textBaseline='middle';
 g.fillText(s.ref,x+s.metrics.dx,y+s.metrics.dy)
}
function placeRouteBadges(g,candidates,boxes){
 const used=[];
 g.font='700 10px '+mapTypeface(false);
 candidates.sort((a,b)=>a.score-b.score);
 for(const p of candidates){
  const {x,y,ref,color}=p;
  if(used.some(q=>Math.hypot(q.x-x,q.y-y)<(q.ref===ref&&q.color===color?525:125)))continue;
  const metrics=measureBadge(g,ref),half=Math.max(8,metrics.width/2+4);
  if(x-half<4||x+half>innerWidth-4||boxes.some(([u,v,r])=>Math.abs(x-u)<r+half+5&&Math.abs(y-v)<23))continue;
  const pos=map.unproject([x,y]);
  const s=placeSymbol(p.key,drawRouteBadge,pos.lng,pos.lat,x,y);
  s.half=half;s.metrics=metrics;s.ref=ref;s.ink=routeInk(color,p.dark);s.font=g.font;s.dark=p.dark;
  boxes.push([x,y,half+3]);used.push(p)
 }
}
function drawRouteBadge(g,s){
 g.save();g.beginPath();g.roundRect(s.x-s.half,s.y-7.5,s.half*2,15,4.5);
 g.fillStyle=s.ink.color;g.fill();g.lineWidth=1.5;g.strokeStyle=s.dark?'#101927':'#fff';g.stroke();
 g.fillStyle=s.ink.text;badgeText(g,s,s.x,s.y);g.restore()
}
function placeExits(g,rows,X,Y,w,h,z,boxes){
 const size=Math.min(16,12+(z-16.5)*1.5);
 const height=Math.max(10,Math.min(14,Math.round(iconSize*.75+(z-17)*.7)));
 g.font='700 '+Math.round(height*.75)+'px '+mapTypeface(false);
 for(const [id,a,b,ref] of rows){
  const x=X(a,b),y=Y(a,b),r=(ref?height:size)/2;
  if(x<r||y<r||x>w-r||y>h-r)continue;
  const metrics=ref?measureBadge(g,ref):null;
  const half=ref?Math.max(r,Math.ceil(metrics.width/2+2.5)):r;
  if(x<half||x>w-half||boxes.some(([u,v,k])=>Math.abs(x-u)<half+k+2&&Math.abs(y-v)<r+9))continue;
  const s=placeSymbol('exit/'+id,drawExit,a/1e6,b/1e6,x,y);
  s.r=r;s.half=half;s.ref=ref;s.metrics=metrics;s.font=g.font;boxes.push([x,y,half+1])
 }
}
function drawExit(g,s){
 g.save();g.translate(s.x,s.y);
 g.beginPath();
 if(s.ref)g.roundRect(-s.half,-s.r,s.half*2,s.r*2,s.r*.55);
 else g.arc(0,0,s.r,0,Math.PI*2);
 g.fillStyle='#f5a466';g.fill();g.lineWidth=1.2;g.strokeStyle=theme==='dark'?'#212839':'#fff';g.stroke();
 g.strokeStyle=g.fillStyle='#352b2c';
 if(s.ref){
  badgeText(g,s,0,0)
 }else{
  const r=s.r*.53;
  g.beginPath();g.moveTo(-r,0);g.lineTo(r,0);g.moveTo(0,-r);g.lineTo(r,0);g.lineTo(0,r);
  g.lineCap='round';g.lineWidth=1.55;g.stroke()
 }
 g.restore()
}

function drawTransit(g,network,X,Y,w,h,z,dark,boxes,seen){
 const {routes,tracks,stops}=network;
 const halo=dark?'#142338':'#f9fcff';
 g.save();g.lineCap=g.lineJoin='round';
 const badges=z>=14.5?[]:null;
 const runs=[],clip=map.getPitch()>0?transitClipper(w,h):p=>[p];
 for(const track of tracks){
  const source=track.p,limit=z<15?2:4;
  const lines=track.lines.length<=limit?track.lines:track.lines.slice(0,limit);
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
   if(badges)routeAnchors(badges,points,track,lines,routes,w,h,dark);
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
 railFrame={runs,halo,z,badges};
 g.globalAlpha=1;
 const factor=Math.min(1.16,Math.max(.95,symbolScale(z))),startBox=boxes.length;
 g.scale(factor,factor);w/=factor;h/=factor;
 // The caller supplies visible rail markers only, already sorted by priority.
 const pins=stops;
 const labels=[];
 for(const stop of pins){
  const tier=stopTier(stop,z);if(!tier)continue;
  const small=tier<3;
  const px=X(...stop.p)/factor,py=Y(...stop.p)/factor,tram=stop.mode==='tram';
  if(px<0||px>w||py<0||py>h)continue;
  let x=px,y=py;
  if(!small){
   const clampX=v=>Math.min(w-12,Math.max(12,v)),clampY=v=>Math.min(h-12,Math.max(12,v));
   x=clampX(px);y=clampY(py);
   for(let k=0;k<64;k++){
    if(!labels.some(o=>Math.abs(o.x-x)<23&&Math.abs(o.y-y)<23)&&x>=10&&x<w-10&&y>=10&&y<h-10)break;
    const angle=k*Math.PI/4,radius=25*(1+(k>>3));
    x=clampX(px+Math.cos(angle)*radius);y=clampY(py+Math.sin(angle)*radius)
   }
  }
  const key='rail/'+stop.id+(small?'/dot':'/icon');
  const s=placeSymbol(key,drawRailMarker,stop.p[0]/1e6,stop.p[1]/1e6,px*factor,py*factor,x*factor,y*factor);
  s.stop=stop;s.factor=factor;s.small=small;s.tram=tram;
  s.leader=dark?'#abcbfa':'#456ba7';
  labels.push({x,y,stop,tram,small,key,px,py})
 }
 for(const {x,y,stop,tram,small,key,px,py} of labels){
  const name=stop.name;
  if(!name||small&&seen.has(name))continue;
  g.font=(tram?'600 10.5':small?'600 11.5':'600 12')+'px '+mapTypeface(network.tokyo);
  const half=g.measureText(name).width/2+5;
  const gap=small?7:11,off=small?13:17;
  for(const [u,v] of [[x,y+off],[x+gap+half,y],[x-gap-half,y],[x,y-off]]){
   const side=u===x?0:u>x?1:-1;
   if(u-half<0||u+half>w||v<10||v>h-10||boxes.some(([a,b,c])=>Math.abs(a-u)<c+half&&Math.abs(b-v)<21))continue;
   if(labels.some(o=>o.stop!==stop&&Math.abs(o.x-u)<half+(o.small?4:10)&&Math.abs(o.y-v)<14))continue;
   boxes.push([u,v,half]);
   seen.add(name);
   const slot=side||(v>y?'b':'t');
   const s=placeSymbol(key+'/'+slot,drawRailName,stop.p[0]/1e6,stop.p[1]/1e6,px*factor,py*factor,u*factor,v*factor);
   s.stop=stop;s.hitWidth=half*factor;s.hitHeight=11*factor;
   s.factor=factor;s.font=g.font;s.halo=halo;s.color=dark?'#edf5ff':'#404a57';
   s.name=name;
   break
  }
 }
 for(const pin of labels)boxes.push([pin.x,pin.y,pin.small?5:11]);
 for(let i=startBox;i<boxes.length;i++)boxes[i]=boxes[i].map(n=>n*factor);
 g.restore()
}

