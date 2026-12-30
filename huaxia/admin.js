'use strict';
const el=id=>document.getElementById(id),R=LogoRules;
const pendingImages=new Map();
let shared=false,token='',head='',baseTree='',records=[],draft=null,image='',filename='',busy=false,timer;
const target=()=>document.querySelector('input[name=target]:checked').value;
const where=t=>t==='stop'?'公共交通站点':'普通 POI';
function status(text,error=false){
 clearTimeout(timer);el('status').className=error?'error':'';
 el('status').textContent=text;
 timer=setTimeout(()=>el('status').textContent='',error?9500:6000)
}
function controls(){
 for(const k of ['mine','shared','connect','token'])el(k).disabled=busy;
 el('editor').disabled=busy||shared&&!head;
 el('save').disabled=busy||!draft||!image;
 el('save').textContent=shared?'发布到全站':'保存到本机';
 el('connect').textContent=head?'断开连接':'连接';
 el('token').hidden=!!head
}
async function run(fn){
 if(busy)return;
 busy=true;controls();
 try{await fn()}catch(e){status(e.name==='QuotaExceededError'?'本机空间不足，请撤销不再使用的规则。':e.message||'操作失败',true)}
 finally{busy=false;controls()}
}
function reset(){
 draft=null;el('matches').replaceChildren();
 el('preview').className=target()==='stop'?'rail':'';
 el('hint').textContent=target()==='stop'?'匹配具名站点及线路关系中的成员站，例如 network=新沪捷运。':'匹配商店、餐饮、银行、办公机构等普通地点。';
 controls()
}
function clearFile(){
 image=filename='';el('file').value='';el('filename').textContent='选择或拖入 Logo';
 el('thumb').removeAttribute('src');el('preview').hidden=true;el('plus').hidden=false;controls()
}
function switchMode(on){
 shared=on;token=head='';el('token').value='';
 el('mine').setAttribute('aria-pressed',!on);el('shared').setAttribute('aria-pressed',on);
 el('auth').hidden=!on;
 el('scope').textContent=on?'发布后所有访客可见，匹配结果随地图每日更新。':'保存在当前浏览器，清除网站数据后会丢失。个人设置优先于全站规则。';
 records=on?[]:R.local();reset();historyList()
}
async function api(path,method='GET',body){
 const res=await fetch('https://api.github.com/repos/Palewod/OGF-Amap/'+path,{
  method,cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
 if(!res.ok){
  if([409,422].includes(res.status))throw Error('仓库可能已有新版本，请断开并重新连接后再试。');
  throw Error([401,403].includes(res.status)?'请检查令牌及此仓库的 Contents 读写权限。':'GitHub 请求失败（'+res.status+'）')
 }
 return res.json()
}
async function connect(){
 if(head){switchMode(true);return}
 token=el('token').value.trim();el('token').value='';
 if(!token)throw Error('请先填写访问令牌');
 try{
  const rev=await api('commits/main');
  const file=await api('contents/huaxia/custom/index.json?ref='+rev.sha);
  records=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(file.content),c=>c.charCodeAt(0))));
  baseTree=rev.commit.tree.sha;head=rev.sha;historyList();status('已连接 Palewod/OGF-Amap')
 }catch(e){token=head='';throw e}
}
async function publish(next,rule){
 const entries=[];
 function add(path,fields){entries.push({path:'huaxia/custom/'+path,mode:'100644',type:'blob',...fields})}
 add('index.json',{content:JSON.stringify(next)});
 if(!rule.revoked){
  const blob=await api('git/blobs','POST',{content:image.split(',')[1],encoding:'base64'});
  add(rule.id+'/logo.png',{sha:blob.sha});
  for(const [cell,rows] of Object.entries(draft.cells))add(rule.id+'/'+cell+'.json',{content:JSON.stringify(rows)})
 }else{
  add(rule.id+'/logo.png',{sha:null});
  for(const k of rule.cells)add(rule.id+'/'+k+'.json',{sha:null})
 }
 const tree=await api('git/trees','POST',{base_tree:baseTree,tree:entries});
 const commit=await api('git/commits','POST',{message:(rule.revoked?'Revoke':'Publish')+' custom map logo '+rule.id,tree:tree.sha,parents:[head]});
 await api('git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
 baseTree=tree.sha;head=commit.sha;
 if(rule.revoked)pendingImages.delete(rule.id);else pendingImages.set(rule.id,image)
}
function localCommit(next,rule){
 if(JSON.stringify(R.local())!==JSON.stringify(records))throw Error('另一页面已更新记录，请刷新后再试。');
 const key=R.prefix+rule.id+'/',remove=()=>{
  for(const cell of rule.cells)localStorage.removeItem(key+cell);
  localStorage.removeItem(key+'image')
 };
 try{
  if(!rule.revoked){
   localStorage.setItem(key+'image',image);
   for(const [cell,rows] of Object.entries(draft.cells))localStorage.setItem(key+cell,JSON.stringify(rows))
  }
  localStorage.setItem(R.index,JSON.stringify(next));
  if(rule.revoked)remove()
 }catch(e){if(!rule.revoked)remove();throw e}
}
async function commit(rule){
 const next=rule.revoked?records.map(r=>r.id===rule.id?rule:r):[...records,rule];
 if(shared){
  if(!head)throw Error('请连接仓库');
  status('正在提交到 GitHub…');await publish(next,rule)
 }else localCommit(next,rule);
 records=next;el('filter').value='';historyList();
 status((rule.revoked?'已撤销':'已保存')+(shared?'，GitHub Pages 发布后全站生效。':'，返回地图即可查看。'))
}
function historyList(){
 const root=el('history'),query=el('filter').value.toLowerCase().trim();
 root.replaceChildren();el('total').textContent=records.length;
 for(const r of [...records].reverse()){
  if(![r.tag,r.filename].join(' ').toLowerCase().includes(query))continue;
  const row=document.createElement('div');row.className='record';
  const entry=document.createElement('div');entry.className='entry';
  const title=document.createElement('b');title.textContent=r.tag;entry.append(title);
  for(const line of [where(r.target)+' · '+r.count+' 个匹配'+(r.revoked?' · 已撤销':''),r.filename+' · '+new Date(r.created).toLocaleDateString()]){
   const small=document.createElement('small');small.textContent=line;entry.append(small)
  }
  if(!r.revoked){
   const img=new Image();img.alt='';img.loading='lazy';
   img.src=shared?pendingImages.get(r.id)||'custom/'+r.id+'/logo.png':localStorage.getItem(R.prefix+r.id+'/image');row.append(img)
  }
  row.append(entry);
  const action=document.createElement('button');action.textContent=r.revoked?'重新上传':'撤销';
  action.onclick=()=>run(async()=>{
   if(r.revoked){
    el('tag').value=r.tag;document.querySelector('input[value="'+r.target+'"]').checked=true;
    clearFile();reset();el('tag').scrollIntoView({block:'center'});return
   }
   if(confirm('撤销'+(shared?'全站':'本机')+'规则「'+r.tag+'」？'))await commit({...r,revoked:Date.now()})
  });
  row.append(action);root.append(row)
 }
 if(!root.children.length){
  const p=document.createElement('p');p.className='empty';
  p.textContent=query?'没有找到相关记录':shared&&!head?'连接仓库后查看全站记录':'暂无上传记录';root.append(p)
 }
}
// Adapted from Palewod/ogf-brand-index web/admin.js. Only raster output is stored.
function decodeImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve({ source: img, width: img.naturalWidth || 512, height: img.naturalHeight || 512 });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('图片无法解析'));
      };
      img.src = url;
    });
  }

  function inkBox(ctx, w, h) {
    var data = ctx.getImageData(0, 0, w, h).data;
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }


async function handle(file){
 clearFile();if(!file)return;
 if(file.size>2097152||!(/\.(svg|png|webp|jpe?g)$/i.test(file.name)))throw Error('请选择 2 MB 以内的 SVG、PNG、JPG 或 WebP');
 const {source,width,height}=await decodeImage(file);
 const c=document.createElement('canvas');c.width=c.height=384;
 const g=c.getContext('2d'),scale=384/Math.max(width,height);
 g.drawImage(source,0,0,width*scale,height*scale);
 const box=inkBox(g,384,384);
 if(!box)throw Error('图片完全透明，请检查文件');
 const out=document.createElement('canvas');out.width=out.height=96;
 const size=96/Math.max(box.w,box.h),w=box.w*size,h=box.h*size;
 out.getContext('2d').drawImage(c,box.x,box.y,box.w,box.h,(96-w)/2,(96-h)/2,w,h);
 image=out.toDataURL('image/png');filename=file.name;
 el('thumb').src=image;el('filename').textContent=filename;el('preview').hidden=false;el('plus').hidden=true
}
async function check(){
 reset();const rule={tag:R.tag(el('tag').value).join('='),target:target()};
 status('正在查询 OGF…');
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),50000);
 try{
  const res=await fetch(R.url(rule),{signal:ctrl.signal,credentials:'omit'});
  if(!res.ok)throw Error('OGF 查询失败，请稍后再试');
  const result=R.compile(rule,await res.json());
  const area=el('matches');area.textContent=result.count?'匹配到 '+result.count+' 个地点':'未匹配到地点，请核对标签拼写与显示位置。';
  if(result.count){
   draft={...result,...rule};area.append(document.createElement('br'));
   for(const [,x,y,name] of Object.values(result.cells).flat().slice(0,3)){
    const a=document.createElement('a');a.href='./?layer=transit#17/'+y/1e6+'/'+x/1e6;
    a.target='_blank';a.rel='noopener';a.textContent=(name||'查看地点')+' · '+(y/1e6).toFixed(4)+', '+(x/1e6).toFixed(4)+' ↗';area.append(a)
   }
  }
  status('')
 }catch(e){
  if(e.name==='AbortError'||e instanceof TypeError)throw Error('无法连接 OGF，请检查网络后重新匹配。');
  throw e
 }finally{clearTimeout(timeout)}
}
async function save(){
 if(!draft||!image)return;
 if(draft.tag!==R.tag(el('tag').value).join('=')||draft.target!==target()){reset();throw Error('标签已变更，请重新检查匹配。')}
 if(records.some(r=>!r.revoked&&r.tag===draft.tag&&r.target===draft.target))throw Error('相同规则已存在，请先从上传记录中撤销。');
 if(shared&&!confirm('将该 Logo、文件名和标签公开发布至全站？'))return;
 const now=Date.now(),id=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
 await commit({id,tag:draft.tag,target:draft.target,filename,created:now,updated:now,count:draft.count,cells:Object.keys(draft.cells)});
 clearFile();reset()
}
el('mine').onclick=()=>switchMode(false);el('shared').onclick=()=>switchMode(true);
el('connect').onclick=()=>run(connect);el('filter').oninput=historyList;
el('tag').oninput=reset;document.querySelectorAll('[name=target]').forEach(n=>n.onchange=reset);
el('file').onchange=e=>run(()=>handle(e.target.files[0]));
el('drop').ondragover=e=>e.preventDefault();el('drop').ondrop=e=>{e.preventDefault();run(()=>handle(e.dataTransfer.files[0]))};
el('check').onclick=()=>run(check);el('save').onclick=()=>run(save);
switchMode(false);
