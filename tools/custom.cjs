// Run only during the daily data publish. A failed rule keeps its last snapshot.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const R=require('../huaxia/logo-rules.js');
function refresh(root,query){
 const index=path.join(root,'index.json');
 const rules=JSON.parse(fs.readFileSync(index,'utf8'));
 let changed=false;
 for(const rule of rules){
  if(rule.revoked||!/^[0-9a-f]{24}$/.test(rule.id))continue;
  let result;
  try{result=R.compile(rule,query(R.url(rule)))}
  catch(e){console.warn('Keeping previous matches for',rule.id);continue}
  const dir=path.join(root,rule.id);
  const cells=Object.keys(result.cells);
  const stale=rule.cells.filter(k=>!cells.includes(k)&&/^\d+_\d+$/.test(k));
  const edits=[];
  for(const [key,rows] of Object.entries(result.cells)){
   const file=path.join(dir,key+'.json'),text=JSON.stringify(rows);
   if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==text)edits.push([file,text])
  }
  if(!edits.length&&!stale.length)continue;
  for(const [file,text] of edits)fs.writeFileSync(file,text);
  for(const k of stale)fs.rmSync(path.join(dir,k+'.json'),{force:true});
  Object.assign(rule,{cells,count:result.count,updated:Date.now()});changed=true
 }
 if(changed)fs.writeFileSync(index,JSON.stringify(rules))
}
if(require.main===module)refresh(path.resolve(__dirname,'../huaxia/custom'),url=>{
 const body=execFileSync('curl',['-4','-fsSL','--compressed','--max-time','55','-A','OGF-Amap/2',url],{maxBuffer:8*1024*1024});
 return JSON.parse(body)
});
module.exports=refresh;

