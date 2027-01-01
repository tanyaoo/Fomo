'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {LocalSemanticIndex,MODEL}=require('../desktop/ai-semantic.cjs');
const I=require('../dist/ai-insights.js');
const now=new Date(2026,11,31,12).toISOString(),memo=(id,content,extra={})=>({id,content,created:now,updated:now,deleted:false,...extra});
const rows=[memo('anchor','以规则限制冲动'),memo('match','少同时接几件任务'),memo('unrelated','栽培鲜花'),memo('doc','少同时接几件任务',{form:'document'}),memo('deleted','以规则限制冲动',{deleted:true})];
const digest='a'.repeat(64);async function clean(dir){const relative=path.relative(path.resolve(os.tmpdir()),path.resolve(dir));assert.ok(relative.startsWith('fomo-semantic-')&&!relative.includes(path.sep));await fs.rm(dir,{recursive:true,force:true});}
test('local semantic index uses local model vectors, caches incrementally, excludes documents and stale ranking, never calls remote destinations',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-semantic-'));const calls=[];
 try{const index=new LocalSemanticIndex({fetchImpl:async(url,init)=>{assert.ok(url.startsWith('http://127.0.0.1:11434/'));assert.equal(init.redirect,'error');if(url.endsWith('/api/tags'))return new Response(JSON.stringify({models:[{name:MODEL,digest}]}));const body=JSON.parse(init.body);assert.equal(body.model,MODEL);assert.equal(body.truncate,false);calls.push(body.input);return new Response(JSON.stringify({embeddings:body.input.map(t=>t.includes('鲜花')?[0,1,0]:[1,.01,0])}));}});
 let r=await index.search(dir,rows,{noteId:'anchor',requestId:'r1'});assert.deepEqual(r.ids,['match']);assert.equal(r.indexed,3);assert.equal(r.cached,0);assert.equal(calls.flat().length,3);
 const p=I.plan(rows,{range:'anchorSemantic',ids:r.ids,indexed:r.indexed},'anchor',Date.now());assert.deepEqual(p.sources.map(s=>s.id),['anchor','match']);assert.equal(index.verify(r.ticket,dir,rows,'anchor',p.scope),true);assert.throws(()=>index.verify(r.ticket,dir,rows,'anchor',{...p.scope,ids:['unrelated']}),/变化/);
 assert.doesNotMatch(await fs.readFile(path.join(dir,'ai-semantic-index-v1.json'),'utf8'),/栽培|冲动|规则|任务/);
 const detail=await index.search(dir,rows,{noteId:'anchor',requestId:'detail',purpose:'related-detail'});assert.deepEqual(detail.ids,['match']);assert.equal(detail.ticket,'');r=await index.search(dir,rows,{noteId:'anchor',requestId:'r2'});assert.equal(r.cached,3);assert.equal(calls.length,1);const queryResult=await index.search(dir,rows,{query:'少接任务',requestId:'query'});assert.ok(queryResult.ids.includes('match'));assert.ok(!queryResult.ids.includes('unrelated'));assert.equal(queryResult.indexed,3);assert.deepEqual(calls.at(-1),['少接任务']);
 const changed=rows.map(m=>m.id==='match'?{...m,content:'少同时接任务。新文字',updated:new Date(Date.now()+1000).toISOString()}:m);
 assert.throws(()=>index.verify(r.ticket,dir,changed,'anchor',{range:'anchorSemantic',ids:r.ids,indexed:r.indexed}),/变化/);
 r=await index.search(dir,changed,{noteId:'anchor',requestId:'r3'});assert.equal(r.cached,2);assert.deepEqual(calls.at(-1),['少同时接任务。新文字']);await index.clear(dir);await assert.rejects(fs.stat(path.join(dir,'ai-semantic-index-v1.json')),{code:'ENOENT'});assert.throws(()=>index.verify(r.ticket,dir,changed,'anchor',{range:'anchorSemantic',ids:r.ids,indexed:r.indexed}),/变化/);
 }finally{await clean(dir);}
});
test('missing or cloud-only model never uploads note text; cancelled indexing returns failure',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-semantic-'));try{let calls=0;const missing=new LocalSemanticIndex({fetchImpl:async()=>{calls++;return new Response(JSON.stringify({models:[{name:'bge-m3:cloud',digest}]}));}});await assert.rejects(missing.search(dir,rows,{noteId:'anchor',requestId:'r'}),/未安装/);assert.equal(calls,1);
 const cancel=new LocalSemanticIndex({fetchImpl:async(url,init)=>{if(url.endsWith('/api/tags'))return new Response(JSON.stringify({models:[{name:MODEL,digest}]}));return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true}));}});const pending=cancel.search(dir,rows,{noteId:'anchor',requestId:'cancel'});setTimeout(()=>cancel.cancel('cancel'),40);await assert.rejects(pending,/取消/);assert.equal(cancel.running,null);
 }finally{await clean(dir);}
});test('anchored semantic ranking preserves real lexical evidence when vectors tie',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-semantic-'));try{
 const notes=[memo('source','记录交易计划和止损纪律'),memo('same','交易计划与止损纪律，严格执行'),memo('noise','周末公园散步',{created:new Date(Date.now()+10000).toISOString()})];
 const index=new LocalSemanticIndex({fetchImpl:async(url,init)=>{if(url.endsWith('/api/tags'))return new Response(JSON.stringify({models:[{name:MODEL,digest}]}));return new Response(JSON.stringify({embeddings:JSON.parse(init.body).input.map(()=>[1,0,0])}));}});
 const result=await index.search(dir,notes,{noteId:'source',requestId:'weight-check'});assert.equal(result.ids[0],'same');
 }finally{await clean(dir);}
});

test('topic-map obtains exact local normalized vectors without issuing an insight ticket',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-semantic-'));try{let count=0;const index=new LocalSemanticIndex({fetchImpl:async(url,init)=>{assert.ok(url.startsWith('http://127.0.0.1:11434/'));if(url.endsWith('/api/tags'))return new Response(JSON.stringify({models:[{name:MODEL,digest}]}));const body=JSON.parse(init.body);count+=body.input.length;return new Response(JSON.stringify({embeddings:body.input.map((_,i)=>i===0?[2,0,0]:[0,3,0])}));}});const r=await index.search(dir,rows,{noteId:'anchor',requestId:'map',purpose:'topic-map'});assert.equal(count,3);assert.equal(r.indexed,3);assert.equal(r.sampled,3);assert.equal(r.vectors.length,3);assert.ok(r.vectors.every(([id,v])=>['anchor','match','unrelated'].includes(id)&&Math.abs(Math.hypot(...v)-1)<1e-6));assert.equal(index.tickets.size,0);assert.equal(r.cacheSaved,true);assert.equal((await index.search(dir,rows,{noteId:'anchor',requestId:'map2',purpose:'topic-map'})).vectors.length,3);assert.equal(count,3);
 }finally{await clean(dir);}
});

test('quick card search reuses only a complete existing vector cache without contacting a model',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-semantic-'));try{let calls=0;const index=new LocalSemanticIndex({fetchImpl:async(url,init)=>{calls++;if(url.endsWith('/api/tags'))return new Response(JSON.stringify({models:[{name:MODEL,digest}]}));return new Response(JSON.stringify({embeddings:JSON.parse(init.body).input.map(t=>t.includes('鲜花')?[0,1,0]:[1,.01,0])}));}});
 assert.equal(await index.search(dir,rows,{noteId:'anchor',requestId:'empty',cachedOnly:true}),null);assert.equal(calls,0);
 await index.search(dir,rows,{noteId:'anchor',requestId:'build'});const count=calls,cached=await index.search(dir,rows,{noteId:'anchor',requestId:'reuse',cachedOnly:true});
 assert.deepEqual(cached.ids,['match']);assert.equal(cached.indexed,3);assert.equal(calls,count);assert.ok(index.verify(cached.ticket,dir,rows,'anchor',{range:'anchorSemantic',ids:cached.ids,indexed:cached.indexed}));
 const changed=rows.map(m=>m.id==='match'?{...m,content:m.content+' 新内容'}:m);assert.equal(await index.search(dir,changed,{noteId:'anchor',requestId:'stale',cachedOnly:true}),null);assert.equal(calls,count);
 }finally{await clean(dir);}
});
