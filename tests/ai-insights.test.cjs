'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),I=require('../dist/ai-insights.js');
test('insight library matches seven categories and all 35 unique built-in viewpoints',()=>{const prefs=I.normalizePrefs({});assert.equal(I.tabs.length,7);assert.equal(I.views.length,35);assert.equal(new Set(I.views.map(v=>v.id)).size,35);assert.deepEqual(['featured','review','decision','awareness','inspiration','mine','recent'].map(t=>I.list(t,prefs).length),[15,7,8,14,6,0,0]);assert.ok(I.views.every(v=>v.prompt.length>=20));});
const now=new Date(2026,11,30,12),memo=(id,content,created,extra={})=>({id,content,created:created.toISOString(),updated:created.toISOString(),images:[],deleted:false,...extra});
const rows=[memo('today','今日记录 #工作/研发',now),memo('old','旧日记录 #生活',new Date(2026,10,1,12)),memo('yesterday','昨天记录 #工作',new Date(2026,11,29,12)),memo('doc','文稿 #工作',now,{form:'document'}),memo('deleted','已删除 #工作',now,{deleted:true})];
test('insight ranges and include/exclude tags filter only active short notes, single note stays isolated',()=>{assert.deepEqual(I.plan(rows,{range:'today'},'',+now).sources.map(s=>s.id),['today']);assert.deepEqual(I.plan(rows,{range:'yesterday'},'',+now).sources.map(s=>s.id),['yesterday']);assert.deepEqual(new Set(I.plan(rows,{range:'all',tagMode:'include',tags:['工作']},'',+now).sources.map(s=>s.id)),new Set(['today','yesterday']));assert.deepEqual(I.plan(rows,{range:'all',tagMode:'exclude',tags:['工作']},'',+now).sources.map(s=>s.id),['old']);assert.deepEqual(I.plan(rows,{range:'custom',from:'2026-11-01',to:'2026-11-01'},'',+now).sources.map(s=>s.id),['old']);assert.equal(I.plan(rows,{range:'custom',from:'2026-12-30',to:'2026-11-01'},'',+now).invalid,true);assert.deepEqual(I.plan(rows,{range:'all'},'yesterday',+now).sources.map(s=>s.id),['yesterday']);assert.deepEqual(I.plan(rows,{range:'all'},'deleted',+now).missing,['deleted']);});
test('custom views, recent history and independent ranges normalize without sharing or accepting invalid IDs',()=>{const p=I.normalizePrefs({custom:[{id:'custom-1',name:'执行力',prompt:'分析具体行为',description:'复盘'}],scopes:{annual:{range:'year'},reverse:{range:'today'},'custom-1':{range:'custom',from:'2026-01-01',to:'2026-02-01',tagMode:'include',tags:['工作','工作']},unknown:{range:'all'}},recent:['custom-1','reverse','unknown','reverse']});assert.deepEqual(I.list('recent',p).map(v=>v.id),['custom-1','reverse']);assert.equal(I.list('mine',p)[0].name,'执行力');assert.equal(p.scopes.annual.range,'year');assert.equal(p.scopes.reverse.range,'today');assert.deepEqual(p.scopes['custom-1'].tags,['工作']);assert.equal(p.scopes.unknown,undefined);});
test('explicit fast mode evenly samples; full mode reads every selected note',()=>{
 const many=Array.from({length:85},(_,i)=>memo('m-'+i,'这个句子来自笔记'+i+' '+('长文字'.repeat(i%5===0?2200:2)),new Date(+now-i*86400000)));
 const all=I.plan(many,{range:'all',mode:'sample'},'',+now);assert.equal(all.total,85);assert.equal(all.sources.length,60);assert.equal(all.sources[0].id,'m-0');assert.equal(all.sources.at(-1).id,'m-84');assert.equal(all.full+all.truncated,60);assert.ok(all.chars<=I.MAX_CHARS);assert.equal(all.chars,all.sources.reduce((n,s)=>n+s.text.length,0));assert.ok(all.sources.every(s=>s.text===many.find(m=>m.id===s.id).content.slice(0,s.text.length)));const short=I.plan(many.slice(0,20),{range:'all'},'',+now);assert.equal(short.total,20);assert.equal(short.sources.length,20);assert.equal(I.plan(many,{range:'all'},'m-4',+now).total,1);
 const full=I.plan(many,{range:'all'},'',+now);assert.equal(full.sources.length,85);assert.equal(full.truncated,0);assert.equal(full.sampled,false);assert.ok(full.batchCount>1);assert.deepEqual(full.sources.map(x=>x.text),many.map(x=>x.content));assert.equal(I.batches(full).flatMap(x=>x.sources).length,85);for(const b of I.batches(full)){assert.ok(b.chars<=I.MAX_CHARS&&b.sources.length<=I.FULL_MAX_SOURCES);assert.ok(I.batchText('分析主题',full,b).length<=60000);const i=b.offset+1;assert.deepEqual(I.validateBatch('依据 ['+i+']',b).ids,[i]);assert.throws(()=>I.validateBatch('虚构 [999]',b),/引用编号/);}const archive=I.requestText('检查主题',full,'','',{archive:true});assert.ok(archive.content.length>60000);for(const [i,m] of archive.metadata.entries())assert.equal(archive.content.slice(m.offset,m.offset+m.sentChars),full.sources[i].text);
 const req=I.requestText('检查共同主题',all);assert.ok(req.content.length<=60000);for(const [i,m] of req.metadata.entries())assert.equal(req.content.slice(m.offset,m.offset+m.sentChars),all.sources[i].text);
});
test('date boundaries, invalid calendar dates, empty tag inclusions and stale previews are not silently broadened',()=>{
 const future=memo('future','未来日期 #工作',new Date(2027,0,1,12)),badDate=memo('bad','错误日期',now,{created:'bad'}),all=[...rows,future,badDate];assert.ok(I.plan(all,{range:'all'},'',+now).sources.some(s=>s.id==='future'));assert.ok(!I.plan(all,{range:'today'},'',+now).sources.some(s=>s.id==='future'));assert.equal(I.plan(all,{range:'custom',from:'2026-02-31',to:'2026-03-03'},'',+now).invalid,true);assert.equal(I.plan(all,{range:'all',tagMode:'include',tags:[]},'',+now).invalid,true);
 const plan=I.plan(rows,{range:'all'},'',+now),spec={scope:plan.scope,asOf:plan.asOf,matched:plan.total,prompt:'核对记录'};assert.equal(I.verify(rows,spec,plan.sources).total,3);assert.throws(()=>I.verify(rows,spec,plan.sources.slice(1)),/变化/);assert.throws(()=>I.verify([...rows,memo('new','新增符合范围的笔记',now)],spec,plan.sources),/变化/);assert.throws(()=>I.verify(rows,{...spec,scope:{range:'today'}},plan.sources),/变化/);const one=I.plan(rows,{range:'today'},'',+now);assert.throws(()=>I.verify(rows,{...spec,scope:one.scope,matched:one.total},one.sources),/至少需要 2 条/);
});

test('single card insight keeps anchor first, ranks independent local related notes, never broadens opt-out or sends documents',()=>{
 const anchor=memo('anchor','做事不要依赖意志力，执行力来自限制同时任务，先减少步骤 #行动/工作',now);
 const related=memo('related','交易执行力来自限制同时任务，先减少步骤，固定边界 #交易/纪律',new Date(+now-86400000));
 const duplicate=memo('copy',related.content,new Date(+now-2*86400000));
 const other=memo('other','鲜花种植需要充足阳光 #园艺',now);
 const doc=memo('doc2',related.content,now,{form:'document'});
 const deleted=memo('deleted2',related.content,now,{deleted:true});
 const records=[anchor,related,duplicate,other,doc,deleted];
 const p=I.plan(records,{range:'anchorRelated'},'anchor',+now);
 assert.equal(p.sources[0].id,'anchor');assert.equal(p.sources.slice(1).filter(s=>['related','copy'].includes(s.id)).length,1);assert.ok(!p.sources.some(s=>['doc2','deleted2','other'].includes(s.id)));assert.ok(p.sources.length<=11);
 const req=I.requestText(I.anchorView.prompt,p,'anchor');assert.match(req.content,/\[1\] 当前笔记/);assert.match(req.content,/关联笔记/);
 const spec={scope:p.scope,asOf:p.asOf,matched:p.total,prompt:I.anchorView.prompt,noteId:'anchor'};assert.equal(I.verify(records,spec,p.sources).sources.length,p.sources.length);
 assert.throws(()=>I.verify(records,spec,[...p.sources].reverse()),/变化/);
 assert.deepEqual(I.plan(records,{range:'all'},'anchor',+now).sources.map(s=>s.id),['anchor']);
 assert.equal(I.plan(records,{range:'anchorRelated'},'',+now).invalid,true);
 const sparse=I.plan([anchor,other],{range:'anchorRelated'},'anchor',+now);assert.equal(sparse.sources.length,1);
});

test('insight delivery rejects fabricated references and missing anchor citation; code and links are not evidence',()=>{const p={scope:{range:'anchorRelated'},sources:[{},{}]};assert.equal(I.validateReport('具体证据 [1]。',p),'具体证据 [1]。');assert.throws(()=>I.validateReport('无引用的泛泛总结',p),/缺少/);assert.throws(()=>I.validateReport('不存在 [99]',p),/不存在/);assert.throws(()=>I.validateReport('只引用其他材料 [2]',p),/当前笔记/);assert.throws(()=>I.validateReport('不是证据 '+String.fromCharCode(96)+'[1]'+String.fromCharCode(96),p),/缺少/);assert.match(I.systemPrompt,/摘录、网文、他人观点/);});

test('all 35 viewpoints have independent, inspectable analysis contracts and never silently presuppose a date scope',()=>{assert.equal(I.views.length,35);assert.equal(new Set(I.views.map(v=>v.prompt)).size,35);for(const v of I.views){assert.equal(v.range,'all',v.id);assert.ok(v.prompt.length>65&&v.prompt!==v.description,v.id);assert.equal(I.normalizeScope(undefined,v.range).range,'all');}const get=id=>I.views.find(v=>v.id===id).prompt;assert.match(get('inner'),/两种内在声音/);assert.match(get('inner'),/希望保护/);assert.match(get('happiness'),/一个最有记录支持/);assert.match(get('reading'),/两条.*一条/);assert.match(get('reading'),/没有联网/);assert.match(get('dashboard'),/健康、工作、娱乐、爱/);assert.ok(get('mbti').includes('外倾/内倾'));assert.match(get('reverse'),/逆向推演/);});

test('anchor expansion is bounded, recomputable and evidence-grounded',()=>{
 const I=require('../dist/ai-insights.js'),{rows}=require('../scripts/eval-ai-retrieval.cjs');
 const scope={range:'anchorExpanded',terms:['回顾','历史笔记','反复发生','碎片想法','主题','日记']};
 const p=I.plan(rows,scope,'memory',Date.now());assert.equal(p.sources[0].id,'memory');assert.ok(p.sources.length<=11);assert.equal(p.sources.slice(1,6).filter(s=>['memory-a','memory-b','memory-c'].includes(s.id)).length,3);
 assert.equal(I.verify(rows,{scope,noteId:'memory',prompt:'分析',asOf:p.asOf,matched:p.total},p.sources).sources.length,p.sources.length);
 assert.throws(()=>I.verify(rows,{scope,noteId:'memory',prompt:'分析',asOf:p.asOf,matched:p.total},[...p.sources.slice(0,-1),{...p.sources.at(-1),text:'虚构原文'}]),/变化/);
 assert.equal(I.plan(rows,scope,'',Date.now()).invalid,true);assert.equal(I.plan(rows,{range:'anchorExpanded',terms:[]},'memory',Date.now()).invalid,true);
});

test('full insight fails closed when volume exceeds the explicit capacity and does not silently sample',()=>{const many=Array.from({length:601},(_,i)=>memo('m-'+i,'文字 #工作',new Date(+now-i*86400000)));let p=I.plan(many,{range:'all'},'',+now);assert.ok(p.blocked);assert.equal(p.total,601);assert.equal(p.sources.length,0);assert.throws(()=>I.verify(many,{scope:p.scope,asOf:p.asOf,matched:p.total,prompt:'分析'},p.sources),/完整分析上限/);p=I.plan(many,{range:'all',mode:'sample'},'',+now);assert.equal(p.sources.length,60);assert.ok(p.sampled);});

test('201 short selected notes fit one request without time sampling or a 60-note split',()=>{const many=Array.from({length:201},(_,i)=>memo('short-'+i,'独立想法 '+i+' #短记',new Date(+now-i*86400000)));const p=I.plan(many,{range:'all'},'',+now);assert.equal(p.sources.length,201);assert.equal(p.batchCount,1);assert.equal(p.truncated,0);assert.equal(I.coverage(p).mode,'full');assert.equal(I.coverage(p).batches,undefined);const built=I.requestText('分析全部文字',p);assert.ok(built.content.length<60000);assert.equal(built.metadata.length,201);assert.equal(I.validateReport('首尾依据 [1] [201]',p),'首尾依据 [1] [201]');});

test('card insight excludes tag-only noise and normalized duplicate notes, and card perspectives stay independent',()=>{
 const source=memo('anchor-card','执行计划：减少同时处理的任务，建立启动条件 #工作',now),related=memo('evidence-card','执行计划 减少同时处理的任务，建立启动条件！ #工作',now),noise=memo('noise-card','花园里种植玫瑰 #工作',now);
 const p=I.plan([source,related,noise],{range:'anchorRelated'},source.id,+now);
 assert.equal(p.sources[0].id,source.id);assert.ok(!p.sources.some(s=>s.id===noise.id));assert.equal(I.cardViews.length,2);assert.ok(I.cardViews.every(v=>v.prompt.includes('[1]')&&v.prompt.includes('[n]')));assert.notEqual(I.cardViews[0].prompt,I.cardViews[1].prompt);
});
