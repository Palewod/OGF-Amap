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
 if(z>=((tram||stop.mode==='light_rail')?15:(stop.iconZoom??=Math.min(splitZoom,stationZoom(stop.p[1])))))return 3;
 if(z>=(tram?14.5:13))return 2;
 if(z>=(tram?13:11.5)&&stop.terminals.length)return 1;
 return 0
}
// The line and badge share the source colour in both themes.
const routeInks=new Map();
let colourParser;
function routeInk(source){
 if(routeInks.has(source))return routeInks.get(source);
 // The feed supplies CSS names or 3/6-digit hex. Normalize only for comparison.
 colourParser??=document.createElement('canvas').getContext('2d');
 colourParser.fillStyle='#718096';
 colourParser.fillStyle=source;
 const color=colourParser.fillStyle;
 const rgb=parseInt(color.slice(1),16),r=rgb>>16,g=rgb>>8&255,b=rgb&255;
 // Prefer white except on yellow/gold or very bright backgrounds.
 const yellow=r>=185&&g>=160&&g>=r*.72&&b<Math.min(r,g)*.8;
 const bright=.2126*r+.7152*g+.0722*b>=205;
 const ink={color,text:yellow||bright?'#000':'#fff'};
 routeInks.set(source,ink);
 return ink
}

// Clip in ground coordinates before perspective division. A point behind
// the camera can otherwise project to the opposite side of the screen.
function transitClipper(w,h){
 const M=maplibregl.MercatorCoordinate;
 const corner=(x,y)=>M.fromLngLat(map.unproject([x,y]));
 const top=groundTop(h);
 const quad=[corner(-32,top),corner(w+32,top),corner(w+32,h+32),corner(-32,h+32)];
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
function strokeTracks(g,{runs,halo,background}){
 g.save();g.lineCap=g.lineJoin='round';
 for(const border of (background?[false]:[true,false]))for(const run of runs){
  if(run.ferry){
   if(border)continue;
   g.setLineDash([5,4]);g.lineWidth=run.width;g.strokeStyle=run.ink.color;
   g.globalAlpha=.96;g.stroke(run.path);g.setLineDash([]);continue
  }
  g.lineWidth=run.width+(border?Math.min(1.1,run.width*.35):0);g.strokeStyle=border?halo:run.ink.color;
  g.globalAlpha=background ? .3 : border ? .40 : 1;g.stroke(run.path)
 }
 g.restore()
}
// Some services have separate direction relations with no shared route_master.
// A matching colour alone does not identify the same line.
function singleRouteColor(stop,routes){
 let line;
 const members=stop.members;
 for(let i=0;i<(members?members.length:1);i++){
  const ids=(members?members[i]:stop).routes;
  if(!ids)continue;
  for(const id of ids){
   const next=routes[id];
   if(!next?.color)return null;
   if(!line)line=next;
   else if(next!==line&&(!line.ref?.trim()||line.ref!==next.ref||line.mode!==next.mode||
    routeInk(line.color).color!==routeInk(next.color).color))return null
  }
 }
 return line?routeInk(line.color).color:null
}
function drawRailMarker(g,s){
 g.save();g.translate(s.x,s.y);g.scale(s.factor,s.factor);
 if(s.dx||s.dy){
  g.strokeStyle=s.leader;g.lineWidth=1.2;g.beginPath();
  g.moveTo(-s.dx/s.factor,-s.dy/s.factor);g.lineTo(0,0);g.stroke()
 }
 if(s.small){
  g.fillStyle=s.dotColor||'#f8fafc';
  g.strokeStyle=s.dotColor?s.dotRim:'#172335';g.lineWidth=s.dotColor?1.1:1.8;
  g.beginPath();g.arc(0,0,s.size*(s.tram ? .16 : .2),0,Math.PI*2);g.fill();g.stroke()
 }else drawStopIcons(g,s.stop,0,0,s.size,false);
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
    if(line.mode==='train'||line.mode==='railway'||!ref||ref.length>8)continue;
    out.push({x:a,y:b,ref,color:line.color,badge:line.badge,key:'line/'+track.id+'/'+id+'/'+j+'/'+k,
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
// MiSans Demibold route-number artwork. Fetch once, only when a number is visible.
// Station cards and the guide share the same layout as the map.
const badgeStyles=new Map([
 ['circle_outline',{radius:9,outline:true}],['circle',{radius:9}],
 ['square',{radius:0}],['square_outline',{radius:0,outline:true}],
 ['rounded_outline',{radius:4.032,outline:true}]
]);
const routeLayouts=new Map();
let badgeArt,artRequest;
function loadBadgeArt(){
 if(!artRequest)artRequest=fetch('badge-art.json?v=1').then(async response=>{
  if(!response.ok)throw Error('Badge artwork unavailable');
  const {letters,image}=await response.json(),white=new Image();
  white.src=image;await white.decode();
  badgeArt={white,letters};
  routeLayouts.clear();
  if(typeof labels==='function')labels();
  return true
 }).catch(()=>false);
 return artRequest
}
function darkBadgeArt(){
 if(!badgeArt.black){
  const c=document.createElement('canvas'),src=badgeArt.white;
  c.width=src.width;c.height=src.height;
  const g=c.getContext('2d');g.drawImage(src,0,0);
  g.globalCompositeOperation='source-in';g.fillStyle='#070809';g.fillRect(0,0,c.width,c.height);
  badgeArt.black=c
 }
 return badgeArt.black
}
function routeLayout(g,ref,style){
 const circle=style?.radius===9,outline=!!style?.outline;
 const key=(circle?'c':outline?'o':'s')+ref;
 let result=routeLayouts.get(key);
 if(result)return result;
 const single=ref.length===1,latin=/^[A-Za-z0-9]+$/.test(ref);
 if(latin&&!badgeArt)loadBadgeArt();
 const margin=circle?.27:outline?.186:.133;
 const target=18*(circle ? .514 : .577);
 if(latin&&badgeArt){
  // Each record contains the source rectangle, baseline offset and advance.
  const pieces=[];let pen=0,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const ch of ref){
   const tile=badgeArt.letters[ch],x=pen+tile[4],y=tile[5];
   pieces.push({tile,x,y});pen+=tile[6];
   left=Math.min(left,x);right=Math.max(right,x+tile[2]);
   top=Math.min(top,y);bottom=Math.max(bottom,y+tile[3])
  }
  const scale=Math.min(target/(bottom-top),single?18*(circle?.62:.695)/(right-left):.25);
  for(const piece of pieces){
   piece.x=(piece.x-(left+right)/2)*scale;
   piece.y=(piece.y-(top+bottom)/2)*scale
  }
  result={pieces,scale,width:(right-left)*scale}
 }else{
  g.save();g.font='700 13px '+mapTypeface(false);g.textAlign='center';g.textBaseline='middle';
  const metrics=measureBadge(g,ref);
  result={font:g.font,metrics,width:metrics.width};g.restore()
 }
 result.half=single?9:Math.max(9,result.width/2+18*margin);
 if(routeLayouts.size>=256)routeLayouts.clear();
 routeLayouts.set(key,result);
 return result
}
// Keep guide samples and station cards at their own sizes.
const mapBadgeScale=14/18;
function placeRouteBadges(g,candidates,boxes){
 const used=[];
 candidates.sort((a,b)=>a.score-b.score);
 for(const p of candidates){
  const {x,y,ref,color}=p;
  if(used.some(q=>Math.hypot(q.x-x,q.y-y)<(q.ref===ref&&q.color===color?525:125)))continue;
  const style=badgeStyles.get(p.badge),layout=routeLayout(g,ref,style),half=layout.half*mapBadgeScale;
  if(x-half<4||x+half>innerWidth-4||boxes.some(([u,v,r])=>Math.abs(x-u)<r+half+5&&Math.abs(y-v)<23))continue;
  const pos=map.unproject([x,y]);
  const s=placeSymbol(p.key,drawRouteBadge,pos.lng,pos.lat,x,y);
  s.style=style;s.number=layout;s.ref=ref;s.ink=routeInk(color);s.dark=p.dark;s.onRoute=true;
  boxes.push([x,y,half+3]);used.push(p)
 }
}
function badgePlate(g,half,r,expand,color){
 g.beginPath();
 g.roundRect(-half-expand,-9-expand,2*(half+expand),18+2*expand,r?Math.max(0,r+expand):0);
 g.fillStyle=color;g.fill()
}
function drawRouteBadge(g,s){
 const {style,number,ink}=s,outline=style?.outline,r=style?.radius??4.032;
 const black=outline||ink.text==='#000';
 g.save();g.translate(s.x,s.y);
 if(s.onRoute)g.scale(mapBadgeScale,mapBadgeScale);
 if(s.dark!=null)badgePlate(g,number.half,r,s.onRoute?1.6:1.08,s.dark?'#101927':'#fff');
 badgePlate(g,number.half,r,0,ink.color);
 if(outline)badgePlate(g,number.half,r,-1.71,'#fff');
 if(s.onRoute&&s.ref.length===1)g.scale(.9,.9);
 if(number.pieces){
  const sheet=black?darkBadgeArt():badgeArt.white,k=number.scale;
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  for(const {tile,x,y} of number.pieces){
   g.drawImage(sheet,tile[0],tile[1],tile[2],tile[3],x,y,tile[2]*k,tile[3]*k)
  }
 }else{
  g.fillStyle=black?'#070809':'#fff';
  const k=Math.min(1,(number.half*2-5)/number.width);
  g.scale(k,k);badgeText(g,{...number,ref:s.ref},0,0)
 }
 g.restore()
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

function drawTransit(g,network,X,Y,w,h,z,dark,boxes,seen,background=false,linesOnly=false){
 const {routes,tracks,stops}=network;
 const halo=dark?'#142338':'#f9fcff';
 g.save();g.lineCap=g.lineJoin='round';
 const tilt=skylineMix();
 const badges=tilt<.65&&!linesOnly&&!background&&z>=14.5?[]:null;
 const runs=[],clip=map.getPitch()>0?transitClipper(w,h):p=>[p];
 for(const track of tracks){
  const ferry=routes[track.lines[0]]?.mode==='ferry';
  if(ferry&&(background||!transitMode||z<10.5))continue;
  const source=track.p,limit=ferry&&z<14?1:z<15?2:4;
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
   if(!ferry&&badges)routeAnchors(badges,points,track,lines,routes,w,h,dark);
   lines.forEach((id,i)=>{
    const line=routes[id],tram=line.mode==='tram';
    const width=ferry?Math.min(1.45,.75+Math.max(0,z-12)*.1):routeWidth(z,tram,lines.length);
    const color=ferry?(z>=14&&line.color||(dark?'#4ba8db':'#2188bd')):line.color;
    const shift=(i-(lines.length-1)/2)*width;
    const path=new Path2D();
    points.forEach(([x,y],j)=>{
     const a=points[j-1]||points[j],b=points[j+1]||points[j],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
     const u=x-dy/len*shift,v=y+dx/len*shift;
     if(j)path.lineTo(u,v);else path.moveTo(u,v)
    });
    runs.push({path,width,ink:routeInk(color),tram,id,ferry})
   })
  }
 }
 runs.sort((a,b)=>Number(b.ferry)-Number(a.ferry)||Number(a.tram)-Number(b.tram)||a.id-b.id);
 railFrame={runs,halo,z,badges,background};
 if(linesOnly||background){g.restore();return}
 g.globalAlpha=1;
 const factor=Math.min(1.16,Math.max(.95,symbolScale(z))),startBox=boxes.length;
 g.scale(factor,factor);w/=factor;h/=factor;
 // The caller supplies visible rail markers only, already sorted by priority.
 const pins=stops,size=stopDiameter(poiDiameter(z))/factor;
 const labels=[];
 for(const stop of pins){
  const tier=stopTier(stop,z);if(!tier)continue;
  const small=tilt>.65||!!stop.members||tier<3;
  const px=X(...stop.p)/factor,py=Y(...stop.p)/factor,tram=stop.mode==='tram';
  if(px<0||px>w||py<h*tilt*.51||py>h)continue;
  if(tilt>.65&&labels.some(q=>Math.abs(px-q.x)<52&&Math.abs(py-q.y)<30))continue;
  const radius=small?size*.2+1.5:size/2+2.5;
  const extent=radius+(small?0:iconSpan(stop,size)/2);
  let x=px,y=py;
  if(!small){
   const clampX=v=>Math.min(w-extent-1,Math.max(extent+1,v)),clampY=v=>Math.min(h-radius-1,Math.max(radius+1,v));
   x=clampX(px);y=clampY(py);
   for(let k=0;k<64;k++){
    if(!labels.some(o=>Math.abs(o.x-x)<extent+o.extent+1&&Math.abs(o.y-y)<radius+o.radius+1)&&x>=10&&x<w-10&&y>=10&&y<h-10)break;
    const angle=k*Math.PI/4,step=(size+8)*(1+(k>>3));
    x=clampX(px+Math.cos(angle)*step);y=clampY(py+Math.sin(angle)*step)
   }
  }
  const key='rail/'+stop.id+(small?'/dot':'/icon');
  const s=placeSymbol(key,drawRailMarker,stop.p[0]/1e6,stop.p[1]/1e6,px*factor,py*factor,x*factor,y*factor);
  s.stop=stop;s.factor=factor;s.size=size;s.hitHeight=Math.max(15,radius*factor);s.small=small;s.tram=tram;s.hitWidth=Math.max(15,extent*factor);
  s.dotColor=small?singleRouteColor(stop,routes):null;
  s.dotRim=dark?'#172335':'#fff';
  s.leader=dark?'#abcbfa':'#456ba7';
  labels.push({x,y,stop,tram,small,key,px,py,extent,radius})
 }
 for(const {x,y,stop,tram,small,key,px,py,extent,radius} of labels){
  const name=stop.name;
  if(!name)continue;
  g.font=(tram?'600 10.5':small?'600 11.5':'600 12')+'px '+mapTypeface(network.tokyo);
  const half=g.measureText(name).width/2+5;
  const gap=small?radius+2:extent,off=radius+8;
  for(const [u,v] of [[x+gap+half,y],[x-gap-half,y],[x,y+off],[x,y-off]]){
   const side=u===x?0:u>x?1:-1;
   if(u-half<0||u+half>w||v<10||v>h-10||boxes.some(([a,b,c])=>Math.abs(a-u)<c+half&&Math.abs(b-v)<21))continue;
   if(labels.some(o=>o.stop!==stop&&Math.abs(o.x-u)<half+o.extent&&Math.abs(o.y-v)<o.radius+8))continue;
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
 for(const pin of labels)boxes.push([pin.x,pin.y,pin.extent]);
 for(let i=startBox;i<boxes.length;i++)boxes[i]=boxes[i].map(n=>n*factor);
 g.restore()
}

