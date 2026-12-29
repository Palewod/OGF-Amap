// OGF Better iD v1.2.0 editor.js road and track renderer, adapted for Canvas.
function transport(sources,signalsById,mpp){
  var svgNamespace = "http://www.w3.org/2000/svg";
  var earthRadius = 6371008.8;
  var roadHighways = ["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service", "track", "road", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"];
  var laneWidthByClass = { motorway: 3.75, trunk: 3.75, primary: 3.5, secondary: 3.5, tertiary: 3.5, unclassified: 3.25, residential: 3.25, living_street: 3, service: 3, track: 3, road: 3.25, motorway_link: 3.75, trunk_link: 3.75, primary_link: 3.5, secondary_link: 3.5, tertiary_link: 3.5 };
  const railwayTypes=new Set(["rail","light_rail","subway","tram","narrow_gauge","funicular","monorail"]);
  var roadDefaults = { enabled: true, showRail:true, laneWidth: 3.5, classScale: true, showLanes: true, roundCorners: true, cornerRadius: 5, smoothBends: true, bendStrength: 0.8, centerOpacity: 0.32, opacity: 1 };
  var maxRoadWays = 4e3;
  var minRoadPixels = 2;
  var maxRoadWidth = 60;
  const dashMeters = 15, gapMeters = 12;
  var roadSurfaceColor = "#818b96";
  var roadEdgeColor = "#d9dde1";
  const majorHighways = new Set(["motorway", "trunk", "primary", "secondary", "tertiary"]);
const settings=roadDefaults;let renderedLaneLines=0;
    function parseCount(value) {
      const number = Number(String(value == null ? "" : value).trim());
      return Number.isInteger(number) && number >= 1 && number <= 12 ? number : 0;
    }
    function parseWidth(value) {
      const match = /^\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:m|meter|meters|\u7C73)?\s*$/.exec(String(value == null ? "" : value));
      if (!match) return 0;
      const number = Number(match[1].replace(",", "."));
      return Number.isFinite(number) && number >= 0.5 && number <= maxRoadWidth ? number : 0;
    }
    function laneCount(tags) {
      const direct = parseCount(tags.lanes);
      if (direct) return direct;
      const forward = parseCount(tags["lanes:forward"]);
      const backward = parseCount(tags["lanes:backward"]);
      if (forward || backward) return Math.min(12, Math.max(1, forward + backward));
      return 0;
    }
    function isOneWay(tags) {
      const oneway = String(tags.oneway == null ? "" : tags.oneway).toLowerCase();
      const junction = String(tags.junction == null ? "" : tags.junction).toLowerCase();
      const explicitTwoWay = ["no", "false", "0"].includes(oneway);
      return !explicitTwoWay && (["yes", "true", "1", "-1"].includes(oneway) ||
        junction === "roundabout" || junction === "circular" || (!oneway && tags.highway === "motorway"));
    }
    function defaultLaneCount(tags, single) {
      if (["living_street", "service", "track"].includes(tags.highway)) return 1;
      return (single ? 1 : 2) * (majorHighways.has(tags.highway) ? 2 : 1);
    }
    function roadInfo(tags, highway, mpp) {
      const taggedWidth = parseWidth(tags.width) || parseWidth(tags["width:carriageway"]);
      const taggedLanes = laneCount(tags);
      const oneway = isOneWay(tags);
      const lanes = taggedLanes || defaultLaneCount(tags, oneway);
      const classLaneWidth = settings.classScale ? laneWidthByClass[highway] || settings.laneWidth : settings.laneWidth;
      const width = taggedWidth || lanes * classLaneWidth;
      const widthPx = width / mpp;
      if (widthPx < minRoadPixels) return null;
      return { lanes, oneway, width: Math.min(maxRoadWidth, Math.max(1.2, width)) };
    }
    function formatPoint(point) {
      return Math.round(point[0] * 10) / 10 + " " + Math.round(point[1] * 10) / 10;
    }
    function openPath(points) {
      let path = "";
      for (let index = 0; index < points.length; index++) path += (index ? "L" : "M") + formatPoint(points[index]);
      return path;
    }
    function ringPath(points) {
      if (points.length < 3) return "";
      let path = "M" + formatPoint(points[0]);
      for (let index = 1; index < points.length; index++) path += "L" + formatPoint(points[index]);
      return path + "Z";
    }
    function cleanPoints(points) {
      const clean = [];
      for (const point of points) {
        const last = clean[clean.length - 1];
        if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.05) clean.push(point);
      }
      return clean.length >= 2 ? clean : null;
    }
    // 单侧偏移：斜接连接；过尖的转角退化为斜切（bevel），避免出现长尖刺
    function offsetSide(points, offset) {
      const clean = cleanPoints(points);
      if (!clean) return null;
      const normals = [];
      for (let index = 1; index < clean.length; index++) {
        const dx = clean[index][0] - clean[index - 1][0];
        const dy = clean[index][1] - clean[index - 1][1];
        const length = Math.hypot(dx, dy);
        if (!(length > 1e-6)) return null;
        normals.push([-dy / length, dx / length]);
      }
      const miterLimit = 2;
      const shifted = [];
      for (let index = 0; index < clean.length; index++) {
        if (index === 0 || index === clean.length - 1) {
          const normal = normals[index === 0 ? 0 : normals.length - 1];
          shifted.push([clean[index][0] + normal[0] * offset, clean[index][1] + normal[1] * offset]);
          continue;
        }
        const a = normals[index - 1];
        const b = normals[index];
        const scale = 1 + a[0] * b[0] + a[1] * b[1];
        if (scale < 0.05) {
          shifted.push([clean[index][0] + b[0] * offset, clean[index][1] + b[1] * offset]);
          continue;
        }
        const nx = (a[0] + b[0]) / scale;
        const ny = (a[1] + b[1]) / scale;
        if (Math.hypot(nx, ny) > miterLimit) {
          shifted.push([clean[index][0] + a[0] * offset, clean[index][1] + a[1] * offset]);
          shifted.push([clean[index][0] + b[0] * offset, clean[index][1] + b[1] * offset]);
        } else {
          shifted.push([clean[index][0] + nx * offset, clean[index][1] + ny * offset]);
        }
      }
      return shifted;
    }
    // 路面是一条闭合环：左侧偏移点正序 + 右侧偏移点逆序 + Z
    function ribbonPath(points, halfWidth) {
      const left = offsetSide(points, halfWidth);
      const right = offsetSide(points, -halfWidth);
      if (!left || !right) return "";
      return ringPath(left.concat(right.slice().reverse()));
    }
    // Ground lengths follow the same projection as the road. Never restart
    // the dash at intermediate vertices, including samples on rounded bends.
    function laneMarkings(road, id, mpp, dash, output) {
      const { lanes, oneway } = road.info;
      const sections = markedSections(road);
      if (!sections.length) return;
      const lane = road.half * 2 / lanes;
      const paths = {white:"", yellow:"", double:""};
      function add(type, offset) {
        for (const section of sections) {
          const side = offset === 0 ? section : offsetSide(section, offset);
          if (side) paths[type] += openPath(side);
        }
      }
      for (let i = 1; i < lanes; i++) {
        if (oneway || 2 * i !== lanes) {
          add("white", (i - lanes / 2) * lane);
        } else if (lanes === 2) {
          add(majorHighways.has(road.way.tags.highway) ? "yellow" : "white", 0);
        } else {
          // Keep the pair distinct at low zoom without crossing adjacent lines.
          const offset = Math.min(lane * 0.24, Math.max(0.9, 0.21 / mpp));
          add("double", -offset);
          add("double", offset);
        }
      }
      for (const [type, d] of Object.entries(paths)) {
        if (!d) continue;
        const white = type === "white";
        const color = white ? "#ffffff" : "#ffea80";
        const width = Math.min(lane * 0.3, Math.max(white ? 0.8 : 1, (white ? 0.15 : 0.18) / mpp)).toFixed(3);
        const pattern = type === "double" ? "none" : dash;
        output.push('<path class="ogf-road-lanes" data-way="' + id + '" data-marking="' + type + '" d="' + d +
          '" fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-dasharray="' + pattern +
          '" stroke-linecap="butt" style="fill:none !important;stroke:' + color + ' !important;stroke-opacity:1 !important;' +
          'stroke-width:' + width + 'px !important;stroke-dasharray:' + pattern + ' !important;stroke-linecap:butt !important"/>');
      }
      if (paths.white || paths.yellow || paths.double) renderedLaneLines += lanes - 1;
    }
    // A circular fillet between adjacent straight segments. Keep the actual way
    // untouched, including the pick geometry. Never move a shared junction.
    function railwayInfo(tags,mpp){
      // One deck per mapped track. Use the widest gauge for mixed track.
      let gauge=0;
      for(const value of String(tags.gauge??"").split(";")){
        const match=value.trim().match(/^(\d+(?:\.\d+)?)\s*(mm|m)?$/i);
        if(!match)continue;
        const mm=Number(match[1])*(match[2]?.toLowerCase()==="m"?1000:1);
        if(mm>=250&&mm<=3000)gauge=Math.max(gauge,mm);
      }
      gauge ||= 1435;
      const width=gauge/1000+1.8;
      return width/mpp<minRoadPixels?null:{width,gauge,lanes:0};
    }
    function drawRail(roads,caps,mpp){
      // Paint the full deck first so adjoining ways cannot cover the track.
      const ties=[],rails=[];
      function stroke(kind,d,color,width,dash="none"){
        const w=width.toFixed(3);
        return '<path class="ogf-rail-'+kind+'" d="'+d+'" fill="none" stroke="'+color+
          '" stroke-width="'+w+'" stroke-dasharray="'+dash+'" stroke-linecap="'+(kind==="ties"?"butt":"round")+
          '" stroke-linejoin="round" style="fill:none!important;stroke:'+color+'!important;stroke-width:'+w+
          'px!important;stroke-dasharray:'+dash+'!important;stroke-opacity:1!important"/>';
      }
      for(const {points,info} of roads){
        const gap=info.gauge/1000/mpp;
        const left=offsetSide(points,gap/2),right=offsetSide(points,-gap/2);
        if(!left||!right)continue;
        // A wide dashed stroke creates transverse sleepers without per-tie DOM nodes.
        if(0.60/mpp>=4){
          const dash=(0.22/mpp).toFixed(3)+" "+(0.38/mpp).toFixed(3);
          ties.push(stroke("ties",openPath(points),"#9da5ad",gap+1.05/mpp,dash));
        }
        const d=openPath(left)+openPath(right);
        const width=Math.min(gap*0.7,Math.max(0.85,0.105/mpp));
        rails.push(stroke("steel",d,"#505c68",width));
        if(width>=2.5)rails.push(stroke("head",d,"#b9c2ca",width*0.38));
      }
      const fill=' fill="#c6cbd0" style="fill:#c6cbd0 !important;fill-opacity:1 !important;fill-rule:nonzero !important;stroke:none !important"';
      return roads.map(({way,info,surface})=>'<path class="ogf-rail-deck" data-way="'+
        String(way.id).replace(/[^a-zA-Z0-9_-]/g,"")+'" data-gauge="'+info.gauge+'" data-width="'+
        info.width.toFixed(3)+'" d="'+surface+'"'+fill+'/>').join("")+
        (caps.length?'<path class="ogf-rail-deck" d="'+caps.join("")+'"'+fill+'/>':"")+ties.join("")+rails.join("");
    }
    // Smooth both sides together before separating bridge/tunnel paint layers.
    function joinEnds(roads,shared,mpp){
      const visits=new Map();
      for(const road of roads){
        smoothRoad(road,shared,mpp);
        road.ids=road.ids.slice();
        for(let i=0;i<road.ids.length;i++){
          const id=road.ids[i];
          if(id==null||!shared.has(id))continue;
          const list=visits.get(id)||[];
          list.push({road,start:i===0,end:i===road.ids.length-1});
          visits.set(id,list);
        }
      }
      for(const [id,list] of visits){
        if(list.length!==2||list.some(v=>!(v.start||v.end)||v.road.signals.has(id)))continue;
        const [a,b]=list;
        if(a.road===b.road)continue;
        const half=Math.min(a.road.half,b.road.half);
        const p=a.road.points.at(a.start?0:-1);
        const one=a.road.points.at(a.start?1:-2),two=b.road.points.at(b.start?1:-2);
        const probe={points:[one,p,two],half,way:{nodes:[null,id,null]}};
        smoothRoad(probe,new Set(),mpp);
        if(probe.points.length>3){
          // Split on a sample chord so both faces share an exact end normal.
          const pts=probe.points.slice(1,-1),k=Math.floor(pts.length/2);
          const u=pts[k-1],v=pts[k],mid=[(u[0]+v[0])/2,(u[1]+v[1])/2];
          function replaceEnd({road,start},tail){
            const keys=tail.map(()=>null);keys[keys.length-1]=id;
            if(start){
              road.points.splice(0,1,...tail.reverse());
              road.ids.splice(0,1,...keys.reverse());
            }else{
              road.points.splice(-1,1,...tail);
              road.ids.splice(-1,1,...keys);
            }
          }
          replaceEnd(a,[...pts.slice(0,k),mid]);
          replaceEnd(b,[...pts.slice(k).reverse(),mid]);
        }
        // Ordinary same-level intersections already receive a cap.
        if(!a.road.rail&&a.road.bucket===b.road.bucket)continue;
        const q=a.road.points.at(a.start?0:-1);
        const r=half.toFixed(3);
        const arc="A"+r+" "+r+" 0 0 0 ";
        const left=formatPoint([q[0]-half,q[1]]),right=formatPoint([q[0]+half,q[1]]);
        const base=a.road.bucket.level<b.road.bucket.level?a.road:b.road;
        base.bucket.caps.push("M"+left+arc+right+arc+left+"Z");
      }
    }
    function smoothRoad(road, shared, mpp) {
      const { points, half, way } = road;
      road.ids = way.nodes;
      if (!settings.smoothBends || !settings.bendStrength || points.length < 3) return;
      const next = [points[0]], ids = [way.nodes[0]];
      for (let i = 1; i < points.length - 1; i++) {
        const a = points[i-1], p = points[i], b = points[i+1];
        const inX = p[0]-a[0], inY = p[1]-a[1], outX = b[0]-p[0], outY = b[1]-p[1];
        const l = Math.hypot(inX,inY), r = Math.hypot(outX,outY);
        const turn = Math.atan2(inX*outY-inY*outX, inX*outX+inY*outY);
        const angle = Math.abs(turn), tangent = Math.tan(angle/2);
        // Limit displacement from the editable node. Adjacent arcs never overlap.
        const reach = Math.min(0.49*Math.min(l,r), 30/mpp, 0.8*half/Math.tan(angle/4)) * settings.bendStrength;
        const radius = reach/tangent;
        if (shared.has(way.nodes[i]) || angle < 0.025 || angle > 2.35 ||
            reach < 0.25 || radius <= half*1.02 || !Number.isFinite(radius)) {
          next.push(p); ids.push(way.nodes[i]); continue;
        }
        const ux = inX/l, uy = inY/l;
        const startX = p[0]-ux*reach, startY = p[1]-uy*reach;
        const signed = Math.sign(turn)*radius;
        const cx = startX-uy*signed, cy = startY+ux*signed;
        const steps = Math.min(24, Math.max(3, Math.ceil(angle*Math.sqrt((radius+half)/1.6))));
        for (let k = 0; k <= steps; k++) {
          const t = turn*k/steps;
          next.push([cx+signed*(uy*Math.cos(t)+ux*Math.sin(t)),
                     cy+signed*(uy*Math.sin(t)-ux*Math.cos(t))]);
          ids.push(null);
        }
      }
      next.push(points.at(-1)); ids.push(way.nodes.at(-1));
      road.points = next;
      road.ids = ids;
    }
    // Only shared OSM nodes connect roads. Coordinate crossings (e.g. bridges) don't.
    function indexRoad(road, nodes) {
      const { points, way } = road;
      road.distance = [0];
      road.cuts = [];
      for (let i = 0; i < points.length; i++) {
        const key = road.ids[i];
        if (i) road.distance.push(road.distance[i - 1] + Math.hypot(
          points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
        if (key == null) continue;
        let joint = nodes.get(key);
        if (!joint) nodes.set(key, joint = { count: 0, visits: [] });
        if(road.signals.has(key))joint.signal=road.signals.get(key);
        joint.count += (i > 0) + (i < points.length - 1);
        joint.visits.push({ road, i });
      }
    }
    // Measure an approach up to its next junction, end, or significant bend.
    // Extra collinear survey nodes should not reduce the available radius.
    function approach(road, i, step, nodes) {
      const { points, distance } = road;
      const [x, y] = points[i];
      let arm;
      for (let k = i + step; k >= 0 && k < points.length; k += step) {
        const dx = points[k][0] - x, dy = points[k][1] - y;
        const len = Math.hypot(dx, dy);
        if (len < 0.05) continue;
        if (!arm) {
          arm = { x: dx / len, y: dy / len, half: road.half, trim: 0, road, at: distance[i], step };
        } else if (Math.abs(dx * arm.y - dy * arm.x) > Math.min(1, road.half * 0.06) ||
                   dx * arm.x + dy * arm.y <= arm.span) break;
        const target=nodes.get(road.ids[k]);
        const junction = target?.count >= 3 || target?.signal!=null;
        arm.span = len;
        arm.limit = len * (junction ? 0.5 : 0.98);
        if (junction) break;
      }
      return arm;
    }
    function corner(origin, a, b, radius) {
      const sin = a.x * b.y - a.y * b.x;
      const cos = a.x * b.x + a.y * b.y;
      // Skip reflex, nearly straight and extremely acute wedges.
      if (sin < 0.06 || cos > 0.96) return "";
      // Intersect the two facing kerbs, then set out a tangent circular arc.
      const da = (b.half + cos * a.half) / sin;
      const db = (a.half + cos * b.half) / sin;
      const scale = (1 + cos) / sin;
      const reach = Math.min(radius * scale, a.limit - da, b.limit - db);
      // An obtuse corner on a broad through road can fall behind the node.
      // Its opposite arm supplies the missing part of the same straight kerb.
      const rounded = reach > 0.25 && da >= -a.back && db >= -b.back;
      const ta = da + (rounded ? reach : 0), tb = db + (rounded ? reach : 0);
      a.trim = Math.max(a.trim, Math.min(ta, a.span));
      b.trim = Math.max(b.trim, Math.min(tb, b.span));
      if (!rounded) return "";
      const r = Math.round(100 * reach / scale) / 100;
      function edge(arm, t, h) {
        return formatPoint([origin[0] + arm.x * t - arm.y * h, origin[1] + arm.y * t + arm.x * h]);
      }
      // Extend inside both roads so antialiasing never leaves a bright join.
      return "M" + edge(a, ta, a.half) + "A" + r + " " + r + " 0 0 0 " + edge(b, tb, -b.half) +
        "L" + edge(b, tb, -b.half * 0.65) + "L" + formatPoint(origin) +
        "L" + edge(a, ta, a.half * 0.65) + "Z";
    }
    function edgePoint(o,a,t,h) {
      return [o[0]+a.x*t-a.y*h,o[1]+a.y*t+a.x*h];
    }
    // A pair of unequal road ends, or the two outer kerbs of a fork.
    // Start on the broad cap and meet the smaller carriageway tangentially.
    function taper(o,wide,thin,side,mpp) {
      const delta=wide.half-thin.half;
      if(delta<0.15/mpp || wide.x*thin.x+wide.y*thin.y>-.72)return "";
      const len=Math.min(thin.limit,Math.max(6/mpp,4.5*delta));
      if(len<.5/mpp)return "";
      const a=edgePoint(o,wide,0,side*wide.half);
      const b=edgePoint(o,thin,len,-side*thin.half);
      const lead=Math.min(len*.42,Math.hypot(b[0]-a[0],b[1]-a[1])*.4);
      const p=edgePoint(o,wide,-lead,side*wide.half);
      const q=edgePoint(o,thin,len-lead,-side*thin.half);
      const inset=edgePoint(o,wide,Math.min(wide.limit*.4,.35/mpp),side*wide.half);
      const f=formatPoint;
      return "M"+f(inset)+"L"+f(a)+"C"+f(p)+" "+f(q)+" "+f(b)+
        "L"+f(edgePoint(o,thin,len,0))+"L"+f(o)+"L"+f(edgePoint(o,wide,.01,0))+"Z";
    }
    // Bridge the actual kerb ends, including the outer edge of a wide fork.
    // Only sample the first few metres of each connected arm.
    function mouth(o,arms,mpp){
      const pts=[];
      for(const a of arms){
        const reach=Math.min(a.limit*.85,4/mpp,a.half*1.25);
        for(const side of [-1,1]){
          pts.push(edgePoint(o,a,0,side*a.half),edgePoint(o,a,reach,side*a.half));
        }
      }
      pts.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
      function chain(points){
        const out=[];
        for(const p of points){
          while(out.length>1){
            const a=out.at(-2),b=out.at(-1);
            if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
            out.pop()
          }
          out.push(p)
        }
        out.pop();return out
      }
      return ringPath(chain(pts).concat(chain(pts.reverse())))
    }
    function transitions(origin,arms,mpp,patches){
      if(arms.length<2)return;
      const ends=arms.every(a=>a.at===0||a.at===a.road.distance.at(-1));
      if(!ends)return;
      if(arms.length<=3)patches.push(mouth(origin,arms,mpp));
      if(arms.length!==2&&arms.length!==3)return;
      // Pick the single stem by direction, not lane count. A branch can
      // be wider than the stem. Use the outermost kerb on each side.
      const stem=arms.find(a=>arms.every(b=>a===b||a.x*b.x+a.y*b.y<-.72));
      if(!stem)return;
      for(const side of [-1,1]){
        const other=arms.filter(a=>a!==stem);
        const extent=a=>a.half*Math.abs(stem.x*a.x+stem.y*a.y)+
          side*(stem.x*a.y-stem.y*a.x)*Math.min(a.limit,Math.max(6/mpp,4.5*Math.abs(stem.half-a.half)));
        const branch=other.sort((a,b)=>extent(b)-extent(a))[0];
        const path=stem.half>=branch.half?taper(origin,stem,branch,side,mpp):taper(origin,branch,stem,-side,mpp);
        if(path)patches.push(path);
      }
    }

    function roadLevel(tags){
      const active=v=>!!v&&!["no","0","false","none"].includes(String(v).toLowerCase());
      const tunnel=active(tags.tunnel);
      const layer=String(tags.layer??"").trim();
      const level=/^[+-]?\d+(?:\.\d+)?$/.test(layer)?Number(layer):tunnel?-1:active(tags.bridge)?1:0;
      return {level,tunnel};
    }
    function signalAt(tags) {
      if(!tags || !(tags.highway==="traffic_signals" || tags.traffic_signals==="signal"))return null;
      if(["no","none","dismantled","disused","proposed"].includes(tags.traffic_signals))return null;
      const value=tags["traffic_signals:direction"]||tags.direction;
      return value==="forward"?1:value==="backward"?-1:0;
    }
    function armAllows(a,dir) {
      // step points away from the node. Traffic approaching it moves the other way.
      return (!dir || dir===-a.step) && (!a.road.info.oneway ||
        (a.road.way.tags.oneway==="-1"?-1:1)===-a.step);
    }
    function cut(arm,reach) {
      const end=arm.at+arm.step*reach;
      arm.road.cuts.push([Math.min(arm.at,end),Math.max(arm.at,end)]);
    }
    // White stripes run parallel to the way. A stop bar only spans incoming lanes.
    function zebra(origin,arm,start,length,stop,mpp,output) {
      const h=arm.half, width=2*h;
      if(length<1.1/mpp||width<2.5)return;
      const n=Math.max(2,Math.round(width*mpp/.92));
      const pitch=(width-Math.min(.48/mpp,width*.15))/n;
      let path="";
      function bar(t1,t2,u,v){
        path+=ringPath([[t1,u],[t2,u],[t2,v],[t1,v]].map(([t,d])=>edgePoint(origin,arm,t,d)));
      }
      for(let i=0;i<n;i++){
        const u=(i-(n-1)*.5)*pitch;
        bar(start,start+length,u-pitch*.245,u+pitch*.245);
      }
      if(stop){
        const stripes=path;
        path="";
        const end=start+length;
        const pad=Math.min(.28/mpp,h*.12);
        bar(end+.75/mpp,end+1.15/mpp,-h+pad,arm.road.info.oneway?h-pad:-pad*.35);
        output.push('<path class="ogf-stop" d="'+path+'" fill="#f8fafb" stroke="none"/>');
        path=stripes;
      }
      output.push('<path class="ogf-zebra" data-way="'+String(arm.road.way.id).replace(/[^a-zA-Z0-9_-]/g,"")+
        '" data-approach="'+(-arm.step===1?"forward":"backward")+'" d="'+path+
        '" fill="#f8fafb" stroke="none" style="fill:#f8fafb!important;stroke:none!important;fill-opacity:1!important"/>');
    }
    function signalCrossings(origin,arms,dir,mpp,output){
      if(dir===null || !arms.length)return;
      if(arms.length<=2){
        // A separately mapped signal along a road gets one crossing, even at a way split.
        const incoming=arms.filter(a=>armAllows(a,dir));
        if(dir&&!incoming.length)return;
        const ref=incoming[0]||arms[0];
        const other=arms.find(a=>a!==ref);
        const back=other?Math.min(2/mpp,other.limit*.75):0;
        const front=Math.min((other?2:4)/mpp,ref.limit*.75);
        if(front+back<1.1/mpp)return;
        zebra(origin,ref,-back,front+back,incoming.includes(ref)&&ref.limit>front+1.2/mpp,mpp,output);
        if(other&&incoming.includes(other)&&other.limit>back+1.2/mpp){
          const h=other.half,pad=Math.min(.28/mpp,h*.12);
          const d=ringPath([[.75,-h+pad],[1.15,-h+pad],[1.15,-pad*.35],[.75,-pad*.35]]
            .map(([t,u])=>edgePoint(origin,other,back+t/mpp,u)));
          output.push('<path class="ogf-stop" d="'+d+'" fill="#f8fafb" stroke="none" style="fill:#f8fafb!important;stroke:none!important"/>');
        }
        for(const a of arms)cut(a,(a===ref?front:back)+1.55/mpp);
        return;
      }
      for(const a of arms) {
        const stop=armAllows(a,dir);
        if(dir&&!stop)continue;
        // Leave the rounded corners free, and split short blocks between the two ends.
        let clearance=0;
        for(const other of arms){
          const sin=Math.abs(a.x*other.y-a.y*other.x);
          if(sin>.52)clearance=Math.max(clearance,other.half/sin);
        }
        let start=Math.max(clearance,a.trim)+.55/mpp;
        // For a short approach, give up the extra setback before dropping its stop bar.
        if(stop&&a.limit-start>=1.1/mpp&&a.limit-start<3.2/mpp)start=Math.max(clearance+.1/mpp,Math.min(start,a.limit-3.2/mpp));
        const room=a.limit-start;
        if(room<1.1/mpp)continue;
        const withStop=stop&&room>=2.45/mpp;
        const len=Math.min(4.4/mpp,room-(withStop?1.3/mpp:0));
        zebra(origin,a,start,len,withStop,mpp,output);
        cut(a,start+len+(withStop?1.55:.3)/mpp);
      }
    }
    function junctions(nodes, mpp, crossings) {
      const patches = [];
      const radius = settings.roundCorners ? settings.cornerRadius / mpp : 0;
      for (const joint of nodes.values()) {
        const dir=joint.signal??null;
        if (dir===null && (joint.count < 2 || joint.visits.length < 2)) continue;
        const arms = [];
        for (const { road, i } of joint.visits) {
          for (const step of [-1, 1]) {
            const arm = approach(road, i, step, nodes);
            if (arm) arms.push(arm);
          }
        }
        if (!arms.length) continue;
        const { road, i } = joint.visits[0];
        const origin = road.points[i];
        const h = Math.min(...arms.map(a => a.half));
        transitions(origin,arms,mpp,patches);
        if(arms.length<3)signalCrossings(origin,arms,dir,mpp,crossings);
        if(arms.length<2)continue;
        // Fill the gap on the outside of a bend where two ways end.
        if (joint.visits.every(v => v.i === 0 || v.i === v.road.points.length - 1)) {
          const left = formatPoint([origin[0] - h, origin[1]]);
          const right = formatPoint([origin[0] + h, origin[1]]);
          const arc = "A" + h.toFixed(2) + " " + h.toFixed(2) + " 0 0 0 ";
          patches.push("M" + left + arc + right + arc + left + "Z");
        }
        if (arms.length < 3) continue;
        for (const a of arms) {
          const opposite = arms.find(b => a.x * b.x + a.y * b.y < -0.9995 && Math.abs(b.half - a.half) < 0.1);
          a.back = opposite ? opposite.limit : 0;
        }
        arms.sort((a,b) => Math.atan2(a.y,a.x) - Math.atan2(b.y,b.x));
        for (let j = 0; j < arms.length; j++) {
          const patch = corner(origin, arms[j], arms[(j + 1) % arms.length], radius);
          if (patch) patches.push(patch);
        }
        signalCrossings(origin,arms,dir,mpp,crossings);
        for (const arm of arms) cut(arm,Math.max(h, arm.trim));
      }
      return patches;
    }

    // Remove the union of all junction intervals before offsetting lane lines.
    function markedSections({ points, distance, cuts }) {
      if (!cuts.length) return [points];
      const result = [];
      let k = 1, from = 0;
      function pointAt(d) {
        const t = (d - distance[k - 1]) / (distance[k] - distance[k - 1] || 1);
        return points[k - 1].map((v,j) => v + t * (points[k][j] - v));
      }
      function emit(to) {
        if (to - from < 0.5) return;
        while (k < distance.length - 1 && distance[k] <= from) k++;
        const section = [pointAt(from)];
        while (k < distance.length - 1 && distance[k] < to) section.push(points[k++]);
        section.push(pointAt(to));
        result.push(section);
      }
      cuts.sort((a,b) => a[0] - b[0]);
      for (const [start, end] of cuts) {
        emit(start);
        from = Math.max(from, end);
      }
      emit(distance[distance.length - 1]);
      return result;
    }
    // Presentation attributes alone lose to host rules such as ".layer-osm path {fill:none}".
    // Keep the paint on the actual paths, including the junction infill. Group opacity
    // remains adjustable, and the manifest stylesheet covers pages blocking inline CSS.
    const asphaltStyle = ' style="fill:' + roadSurfaceColor +
      ' !important;fill-opacity:1 !important;fill-rule:nonzero !important;stroke:none !important"';
    function drawRoads(roads, patches, mpp, crossings) {
      const outlines = [], fills = [], markings = [];
      const dash = (dashMeters / mpp).toFixed(3) + " " + (gapMeters / mpp).toFixed(3);
      const shortDash=(8 / mpp).toFixed(3)+" "+(7 / mpp).toFixed(3);
      for (const road of roads) {
        const { way, info, surface } = road;
        const id = String(way.id).replace(/[^a-zA-Z0-9_-]/g, "");
        outlines.push(road.curb ?? surface);
        fills.push('<g class="ogf-road" data-way="' + id + '" data-lanes="' + info.lanes +
          '" data-width="' + (Math.round(info.width * 100) / 100) +
          '"><path class="ogf-road-surface" d="' + surface + '" fill="' + roadSurfaceColor + '"' + asphaltStyle + '/></g>');
        if (!settings.showLanes || info.lanes < 2) continue;
        laneMarkings(road, id, mpp, majorHighways.has(way.tags.highway)?dash:shortDash, markings);
      }
      // Stroke every edge first, then cover all internal seams with opaque asphalt.
      // Group opacity is applied once, including at intersections.
      const curb = Math.min(6, Math.max(0.85, 0.38 / mpp));
      const joints = patches.join("");
      const curbStyle = ' style="fill:none !important;stroke:' + roadEdgeColor + ' !important;stroke-width:' +
        (2 * curb).toFixed(2) + 'px !important;stroke-opacity:1 !important;stroke-dasharray:none !important;stroke-linejoin:round !important"';
      return '<path class="ogf-road-curb" fill="none" stroke="' + roadEdgeColor +
        '" stroke-linejoin="round" stroke-width="' + (2 * curb).toFixed(2) + '" d="' + outlines.join("") + joints +
        '"' + curbStyle + '/>' + fills.join("") + patches.filter(Boolean).map(d=>'<path class="ogf-road-junction" d="'+d+'" fill="'+roadSurfaceColor+'"/>').join('') + markings.join("") + crossings.join("");
    }

    // Use iD's OSM line stack. Leave the original geometry in place for picking,
    // but adjust the ink only for ways rendered in this particular frame.
    const muted = new Set();
    let styledSurface;
      const roads = [], levels = new Map(), current={hasEntity:id=>signalsById[id]};
      const groups=[0,1].map(()=>({items:[],seen:new Set(),shared:new Set()}));
      for (const source of sources) {
        if (!source || source.type !== "way") continue;
        const tags = source.tags || {};
        const rail=!roadHighways.includes(tags.highway);
        if(tags.area==="yes"||(rail&&(!settings.showRail||!railwayTypes.has(tags.railway))))continue;
        const {items,seen,shared}=groups[Number(rail)];
        if (roads.length >= maxRoadWays) break;
        if (source.nodes?.[0]===source.nodes?.at(-1)&&typeof source.geometry === "function") {
          try {
            if (source.geometry(graph()) === "area") continue;
          } catch { continue; }
        }
        if (!Array.isArray(source.nodes) || source.nodes.length < 2) continue;
        const info = rail?railwayInfo(tags,mpp):roadInfo(tags, tags.highway, mpp);
        if (!info) continue;
        for(const {way,points} of [{way:source,points:source.points}]){
          const half = info.width / (2 * mpp);
          const signals=new Map();
          for (const id of way.nodes) {
            const signal=rail?null:signalAt(current.hasEntity(id)?.tags);
            if(signal!==null){signals.set(id,signal);shared.add(id);}
            if (seen.has(id)) shared.add(id);
            seen.add(id);
          }
          const {level,tunnel}=roadLevel(tags);
          const key=level+"/"+tunnel+"/"+rail;
          if(!levels.has(key))levels.set(key,{level,tunnel,rail,shared,caps:[],roads:[],nodes:new Map()});
          const road={way,points,info,half,signals,tunnel,rail,bucket:levels.get(key)};
          items.push(road);
          roads.push(road);
          levels.get(key).roads.push(road);
        }
      }
      if (!roads.length) return [];
      for(const {items,shared} of groups)joinEnds(items,shared,mpp);
      
      renderedLaneLines=0;
      
      // A bridge endpoint may share a real OSM node with a ground-level fork.
      // Connect only explicitly shared endpoints, never geometric crossings.
      const seams=new Map();
      for(const road of groups[0].items){
        indexRoad(road,road.bucket.nodes);
        for(const i of [0,road.ids.length-1]){
          const id=road.ids[i];
          if(id==null||!road.bucket.shared.has(id))continue;
          if(!seams.has(id))seams.set(id,[]);
          seams.get(id).push({road,i});
        }
      }
      for(const ends of seams.values()){
        if(ends.length<2||ends.length>3||ends.every(e=>e.road.bucket===ends[0].road.bucket))continue;
        const arms=ends.map(({road,i})=>approach(road,i,i===0?1:-1,road.bucket.nodes));
        if(arms.includes(undefined)||arms.includes(null))continue;
        const {road,i}=ends[0];
        const base=ends.map(e=>e.road.bucket).sort((a,b)=>a.level-b.level)[0];
        transitions(road.points[i],arms,mpp,base.caps);
      }
      const layers=[...levels.values()].sort((a,b)=>a.level-b.level||Number(b.tunnel)-Number(a.tunnel)||Number(a.rail)-Number(b.rail));
      return layers.map(({roads,nodes,level,tunnel,rail,shared,caps})=>{
        for(const road of roads){
          road.surface=ribbonPath(road.points,road.half);
          if(rail)continue;
          // Avoid transverse kerbs at bridge/tunnel ends and other layer boundaries.
          const start=shared.has(road.ids[0]),end=shared.has(road.ids.at(-1));
          if(start||end){
            const left=offsetSide(road.points,road.half);
            const right=offsetSide(road.points,-road.half);
            if(left&&right)road.curb=openPath(left)+openPath(right)+
              (start?"":openPath([left[0],right[0]]))+
              (end?"":openPath([left.at(-1),right.at(-1)]));
          }

        }
        const crossings=[];
        const patches=rail?[]:junctions(nodes,mpp,crossings).concat(caps);

        const svg=rail?drawRail(roads,caps,mpp):drawRoads(roads,patches,mpp,crossings);
        const ink=[];
        for(const [tag] of svg.matchAll(/<path [^>]*>/g)){
          const attr=k=>tag.match(new RegExp(' '+k+'="([^"]*)"'))?.[1];
          const d=attr('d');if(!d)continue;
          const dash=attr('stroke-dasharray');
          ink.push({kind:attr('class'),path:new Path2D(d),fill:attr('fill'),stroke:attr('stroke'),width:+attr('stroke-width'),cap:attr('stroke-linecap')||'round',dash:dash&&dash!=='none'?dash.split(' ').map(Number):[]})
        }
        return {tunnel,ink}
      })
}


