const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const refresh=require('../tools/custom.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ogap-'));
try{
 const id='a'.repeat(24),dir=path.join(root,id),index=path.join(root,'index.json');
 fs.mkdirSync(dir);
 fs.writeFileSync(index,JSON.stringify([{id,tag:'name=test',target:'poi',cells:[]},{id:'b'.repeat(24),revoked:1}]));
 let calls=0;
 refresh(root,()=>{calls++;return {elements:[{type:'node',id:12,lat:10,lon:150,tags:{shop:'yes',name:'test'}}]}});
 assert.equal(calls,1);
 const cell=path.join(dir,'300_20.json');
 assert.equal(JSON.parse(fs.readFileSync(cell))[0][0],'n12');
 refresh(root,()=>({remark:'incomplete',elements:[]}));
 assert(fs.existsSync(cell));
 refresh(root,()=>({elements:[]}));
 assert(!fs.existsSync(cell));
 assert.equal(JSON.parse(fs.readFileSync(index))[0].count,0);
 console.log('Daily refresh, incomplete response, stale removal and revoked skip OK');
}finally{fs.rmSync(root,{recursive:true,force:true})}
