// Theme is resolved at paint time, independently of cached transport geometry.
// One filter for the vector style and the high-zoom road canvas.
const surfaceRail=['all',
 ['!=',['get','brunnel'],'tunnel'],['!=',['get','location'],'underground'],
 ['in',['to-string',['get','tunnel']],['literal',['','no','false','0']]],
 ['>=',['to-number',['get','layer'],0],0],
 ['any',['all',['!=',['get','subclass'],'subway'],['!=',['get','railway'],'subway'],['!=',['get','kind'],'metro']],
  ['==',['get','brunnel'],'bridge'],['==',['get','location'],'surface'],
  ['==',['get','bridge'],'yes'],['>',['to-number',['get','layer'],0],0]]
];
const nightInk={
 '#818b96':'#252c3b','#d9dde1':'#435267','#ffffff':'#929eaf','#ffea80':'#b6a172',
 '#f8fafb':'#a6b3c3','#c6cbd0':'#35505d','#9da5ad':'#263846','#505c68':'#172734','#b9c2ca':'#64808c'
};
const dayInk={
 '#818b96':'#b6bec5','#d9dde1':'#e1e5e6','#ffffff':'#f9fafb','#ffea80':'#e2ab4e',
 '#f8fafb':'#fafbfc','#c6cbd0':'#e7e3dc','#9da5ad':'#b5aea5','#505c68':'#827e79','#b9c2ca':'#fbfaf6'
};
const roadZoom=16.5;
function releaseRoads(){
 if(map.getLayer('obi-road'))map.removeLayer('obi-road');
 const src=map.getSource('obi');
 if(src){
  const canvas=src.getCanvas();
  map.removeSource('obi');
  canvas.width=canvas.height=1
 }
 canvasStats={}
}
function drawOnlineRoads(){
 const mc=p=>maplibregl.MercatorCoordinate.fromLngLat(p);
 const bounds=map.getBounds(),a=mc(bounds.getNorthWest()),b=mc(bounds.getSouthEast());
 const w=b.x-a.x,h=b.y-a.y;
 if(w<=0||h<=0)return;
 const left=a.x-.1*w,top=a.y-.1*h;
 const scale=Math.min(512*2**map.getZoom()*(mobile?1.5:Math.max(1.5,pixelScale)),(mobile?2048:3072)/(1.2*Math.max(w,h)));
 const width=Math.ceil(1.2*w*scale),height=Math.ceil(1.2*h*scale);
 const mpp=1/(scale*mc(map.getCenter()).meterInMercatorCoordinateUnits());
 const ways=[],seen=new Set(),signals={};for(const e of map.querySourceFeatures('openmaptiles',{sourceLayer:'signals'}))signals[e.properties.node]={tags:e.properties};
 const features=map.querySourceFeatures('openmaptiles',{sourceLayer:'transportation',
  filter:['any',['has','highway'],transitMode?['has','railway']:['all',['has','railway'],surfaceRail]]});
 // Use the original OGF tags wherever available.
 const detailedRoads=features.some(f=>f.properties.refs);
 // An overzoomed parent lacks the shared nodes and signal tags. Do not
 // replace a complete crossing while the detailed child is still loading.
 if(!detailedRoads&&!map.isSourceLoaded('openmaptiles'))return;
 if(!features.length)features.push(...nationalRoads());
 features.sort((a,b)=>Number(!!b.properties.refs)-Number(!!a.properties.refs));
 for(const f of features){
  const p=f.properties;
  if(transitMode&&!p.railway)continue;
  const g=f.geometry;
  let highway=p.class==='minor'?(['living_street','unclassified'].includes(p.subclass)?p.subclass:'residential'):p.class;
  if(p.railway)highway=undefined;
  if(+p.ramp&&/^(motorway|trunk|primary|secondary|tertiary)$/.test(highway))highway+='_link';
  const tags={...p,highway:p.highway||highway},refs=new Map();
  if(p.refs)for(const [x,y,id] of JSON.parse(p.refs))refs.set(x+','+y,id);
  const level=[p.layer||0,p.brunnel||'',p.bridge||'',p.tunnel||'',p.railway||highway].join('/');
  if(p.brunnel==='bridge'||p.brunnel==='tunnel')tags[p.brunnel]='yes';
  for(const line of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]){
   let part=null,prev=null;
   for(const v of line){
    const {x,y}=mc(v),point=[(x-left)*scale,(y-top)*scale];
    const ix=Math.round(x*2**30),iy=Math.round(y*2**30),coord=ix+','+iy;
    let key=refs.get(coord);
    // Resolve rounding at the MVT grid only within this same way.
    if(refs.size&&!key)for(let i=-1;i<=1&&!key;i++)for(let j=-1;j<=1&&!key;j++)key=refs.get((ix+i)+','+(iy+j));
    key??=coord;
    if(prev&&prev.key!==key){
     const [X,Y]=prev.point,[u,t]=point;
     const hash=level+'/'+(prev.key<key?prev.key+';'+key:key+';'+prev.key);
     if(Math.max(X,u)<-128||Math.max(Y,t)<-128||Math.min(X,u)>width+128||Math.min(Y,t)>height+128||seen.has(hash))part=null;
     else{
      seen.add(hash);
      if(!part){part={type:'way',id:ways.length+1,tags,nodes:[prev.key],points:[prev.point]};ways.push(part)}
      part.nodes.push(key);part.points.push(point)
     }
    }
    prev={point,key}
   }
  }
 }
 const layers=transport(ways,signals,mpp);
 if(!layers.length){releaseRoads();return}
 canvasStats={detailedRoads,signals:Object.keys(signals).length,ways:ways.length,zebras:0,stops:0,tracks:0,ties:0};
 const previous=map.getSource('obi');
 const canvas=previous?.getCanvas()||document.createElement('canvas');
 if(canvas.width!==width)canvas.width=width;
 if(canvas.height!==height)canvas.height=height;
 const g=canvas.getContext('2d'),colors=theme==='dark'?nightInk:dayInk;
 g.clearRect(0,0,width,height);
 for(const {tunnel,ink} of layers){
  g.globalAlpha=tunnel?.29:1;
  for(const item of ink){
   if(item.kind==='ogf-rail-steel')canvasStats.tracks++;
   if(item.kind==='ogf-rail-ties')canvasStats.ties++;
   if(item.kind==='ogf-zebra'||item.kind==='ogf-stop'){
    const stop=item.kind==='ogf-stop';
    canvasStats[stop?'stops':'zebras']++;
    g.fillStyle=stop?'#e4eaf2':'#cbd5e1';
    g.fill(item.path);
    if(stop&&mpp>.23){
     g.strokeStyle=g.fillStyle;g.setLineDash([]);
     g.lineWidth=Math.max(.25,Math.min(1.15,1.55-.40/mpp));g.stroke(item.path);
    }
    continue
   }
   if(item.fill&&item.fill!=='none'){g.fillStyle=colors[item.fill]||item.fill;g.fill(item.path)}
   if(item.stroke&&item.stroke!=='none'){
    g.strokeStyle=colors[item.stroke]||item.stroke;
    g.lineWidth=item.kind==='ogf-road-curb'?Math.max(1,item.width*.48):item.kind==='ogf-road-lanes'?Math.max(.65,item.width*.78):item.width;
    g.lineCap=item.cap;g.setLineDash(item.dash);g.stroke(item.path)
   }
  }
 }
 const coordinates=[[0,0],[width,0],[width,height],[0,height]].map(([x,y])=>new maplibregl.MercatorCoordinate(left+x/scale,top+y/scale).toLngLat().toArray());
 if(previous){
  previous.setCoordinates(coordinates);
  previous.play();previous.pause();
  return
 }
 map.addSource('obi',{type:'canvas',canvas,coordinates,animate:false});
 const before=map.getLayer('hx-buildings')?'hx-buildings':map.getStyle().layers.find(l=>l.type==='symbol')?.id;
 map.addLayer({id:'obi-road',type:'raster',source:'obi',minzoom:roadZoom,paint:{'raster-fade-duration':0}},before)
}
