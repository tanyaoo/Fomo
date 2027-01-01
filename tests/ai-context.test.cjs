'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../dist/ai-context.js');
const now=Date.parse('2026-12-30T12:00:00Z'),date='2026-12-30T10:00:00Z';
const m=(id,content,extra={})=>({id,content,created:date,updated:date,deleted:false,images:[],...extra});
test('context defaults to no library data, includes manual order, rejects stale and deleted snapshots',()=>{
 const rows=[m('a','今天的阅读 #记录'),m('private','隔离文字'),m('deleted','已删记录',{deleted:true})];
 assert.deepEqual(C.plan(rows).sources,[]);const manual=C.plan(rows,{ids:['a','deleted']});assert.deepEqual(manual.missing,['deleted']);assert.deepEqual(manual.sources.map(s=>s.id),['a']);assert.equal(C.validate(rows,manual.sources),true);
 assert.throws(()=>C.validate([m('a','变更')],manual.sources),/已变化/);assert.throws(()=>C.validate(rows,[{...manual.sources[0],text:'伪造'}]),/已变化/);
});
test('deterministic related, date and tag scope excludes unavailable and never silently fills from unrelated records',()=>{
 const rows=[m('a','隔离测试 #记录/阅读'),m('b','需要引用的测试笔记 #记录'),m('private','与问题无关'),m('deleted','隔离',{deleted:true}),m('old','隔离历史',{created:'2025-01-01T00:00:00Z'}),m('doc','隔离文稿',{form:'document'})];
 const related=C.plan(rows,{mode:'related',question:'查找隔离',excluded:['old']});assert.deepEqual(new Set(related.sources.map(s=>s.id)),new Set(['a','doc']));assert.equal(related.sources.find(s=>s.id==='doc').kind,'document');
 assert.deepEqual(C.plan(rows,{mode:'related',question:'完全不同的词汇'}).sources,[]);
 assert.deepEqual(new Set(C.plan(rows,{mode:'tag',tag:'记录'}).sources.map(s=>s.id)),new Set(['a','b']));
 assert.ok(!C.plan(rows,{mode:'recent7',now}).sources.some(s=>s.id==='old'));
});
test('budget is explicit and preserves all selected sources with bounded snippets',()=>{
 const rows=Array.from({length:12},(_,i)=>m('note-'+i,'字'.repeat(7000)));
 const plan=C.plan(rows,{mode:'recent30',ids:rows.slice(0,10).map(s=>s.id),now});
 assert.equal(plan.sources.length,10);assert.equal(plan.chars,12000);assert.ok(plan.sources.every(s=>s.truncated));assert.equal(plan.limited,true);assert.ok(C.validate(rows,plan.sources));assert.ok(C.metadata(plan.sources).every(s=>s.content.length<=120));assert.match(C.records(plan.sources),/\[1\] 笔记/);
});
test('automatic intent selects local time ranges without blanket note access',()=>{
 const today=new Date(2026,11,31,12), yesterday=new Date(2026,11,30,12), prior=new Date(2025,11,31,12), future=new Date(2027,11,31,12);
 const rows=[m('today','交易复盘',{created:today.toISOString()}),m('yesterday','昨天记录',{created:yesterday.toISOString()}),m('past','往年今日',{created:prior.toISOString()}),m('future','将来',{created:future.toISOString()})];
 assert.equal(C.automaticMode('我最近反复出现的是什么'),'recent7');
 assert.equal(C.automaticMode('回顾昨天的记录'),'yesterday');
 assert.equal(C.automaticMode('往年今日'),'sameDay');
 assert.equal(C.automaticMode('查找交易'),'related');
 assert.equal(C.automaticMode(''),'manual');
 assert.deepEqual(C.plan(rows,{mode:'yesterday',now:+today}).sources.map(x=>x.id),['yesterday']);
 assert.deepEqual(C.plan(rows,{mode:'sameDay',now:+today}).sources.map(x=>x.id),['past']);
});
test('insight time sampling covers old and new records without exceeding the context budget',()=>{
 const rows=Array.from({length:24},(_,i)=>m('row-'+i,'测试 '+i,{created:new Date(now-i*86400000).toISOString()}));
 rows.push(m('deleted','删除',{deleted:true}));
 const plan=C.plan(rows,{mode:'all',sample:true,now});
 assert.equal(plan.total,24);assert.equal(plan.sources.length,8);assert.equal(plan.sources[0].id,'row-0');assert.equal(plan.sources.at(-1).id,'row-23');assert.equal(new Set(plan.sources.map(s=>s.id)).size,8);assert.ok(plan.chars<=C.TOTAL);
 assert.equal(C.plan(rows,{mode:'recent30',sample:true,now,ids:['row-10']}).sources[0].id,'row-10');
});

test('member-inspired skill selection is deterministic, local, short-note-only and specific to each skill',()=>{const C=require('../dist/ai-context.js'),now=new Date(2026,11,31,12),mk=(id,content,date,extra={})=>({id,content,created:date.toISOString(),updated:date.toISOString(),deleted:false,...extra}),a=mk('recent','坚持记录，限制任务数量 #工作',now),b=mk('yesterday','记录任务限制 #工作',new Date(+now-86400000)),old=mk('old','限制任务数量，记录执行过程 #工作',new Date(2025,11,31,12)),doc=mk('doc','记录任务限制 #工作',now,{form:'document'}),del=mk('deleted','记录任务限制 #工作',now,{deleted:true}),rows=[a,b,old,doc,del];for(const id of ['echo','dream','anniversary','knowledge','happiness','behavior']){const ids=C.skillPlan(rows,id,+now);assert.ok(ids.length>0,id);assert.deepEqual(ids,C.skillPlan(rows,id,+now));assert.ok(!ids.some(x=>['doc','deleted'].includes(x)));assert.ok(ids.length<=10);}assert.equal(C.skillPlan(rows,'knowledge',+now).length,1);assert.equal(C.skillPlan(rows,'anniversary',+now)[0],'old');assert.deepEqual(C.skillPlan([a,b],'anniversary',+now),[]);assert.ok(C.skillPlan(rows,'echo',+now)[0]!=='recent');});

test('conversation evidence wire keeps exact note offsets and rejects combined overflow or mismatched text',()=>{const C=require('../dist/ai-context.js'),now='2026-12-30T00:00:00Z',notes=[{id:'one',content:'真实来源\n第二段',created:now,updated:now,form:'note',deleted:false}];const p=C.plan(notes,{ids:['one']});const result=C.conversationInput('我的问题',p.sources);assert.equal(result.content,'我的问题\n\n本次引用的笔记：\n'+C.records(p.sources));assert.equal(result.content.slice(result.metadata[0].offset,result.metadata[0].offset+result.metadata[0].sentChars),p.sources[0].text);assert.equal(C.validateWire(notes,p.sources,[{role:'user',content:result.content}]),true);assert.throws(()=>C.validateWire(notes,p.sources,[{role:'user',content:'问题但缺少选中的证据'}]),/不一致/);assert.throws(()=>C.conversationInput('字'.repeat(60000),p.sources),/超过 60,000/);assert.equal(C.conversationInput('字'.repeat(60000),[]).content.length,60000);});
test('history sends prior questions and answers by default, old original records only by opt-in, never old background',()=>{const C=require('../dist/ai-context.js'),marker='\n\n本次引用的笔记：\n',turns=[{role:'user',question:'问一',content:'问一'+marker+'[1] OLD_PRIVATE_A'},{role:'assistant',content:'先前回答可能有引文'},{role:'user',question:'洞察问题',content:'洞察问题\n\n本次主动附加的个人背景 PRIVATE_ABOUT\n\n本次洞察范围：真实范围'+marker+'[1] OLD_PRIVATE_B'},{role:'assistant',content:'洞察回答'}];const normal=C.historyPlan(turns);assert.equal(normal.sourceTurns,2);assert.equal(normal.includedTurns,0);assert.doesNotMatch(JSON.stringify(normal.messages),/OLD_PRIVATE|PRIVATE_ABOUT/);assert.ok(JSON.stringify(normal.messages).includes('先前回答'));assert.ok(JSON.stringify(normal.messages).includes('真实范围'));const on=C.historyPlan(turns,true);assert.equal(on.includedTurns,2);assert.equal(on.includedChars,on.sourceChars);assert.match(JSON.stringify(on.messages),/OLD_PRIVATE_A/);assert.match(JSON.stringify(on.messages),/OLD_PRIVATE_B/);assert.doesNotMatch(JSON.stringify(on.messages),/PRIVATE_ABOUT/);assert.deepEqual(turns[0].content,'问一'+marker+'[1] OLD_PRIVATE_A');});

test('AI source date at local midnight is identical to the original note date, not UTC',()=>{
 const {spawnSync}=require('node:child_process'),path=require('node:path');
 const result=spawnSync(process.execPath,['-e',`const assert=require('node:assert/strict'),Core=require('./dist/core.js'),C=require('./dist/ai-context.js'),L=require('./desktop/ai-library-context.cjs');const created='2026-12-29T16:15:00.000Z',m={id:'midnight',created,updated:created,content:'真实原文',deleted:false};assert.equal(Core.memoDateLabel(created),'2026-12-30');assert.match(C.records(C.plan([m],{ids:['midnight']}).sources),/笔记 2026-12-30/);assert.equal(L.buildLibraryContext([m]).notes[0].created,created);assert.equal(Core.memoDateLabel('invalid'),'');`],{cwd:path.resolve(__dirname,'..'),env:{...process.env,TZ:'Asia/Shanghai'},encoding:'utf8',windowsHide:true});
 assert.equal(result.status,0,result.stderr||result.error?.message);
});

test('local library tools count all active record types, not text-only context or recycle bin',()=>{
 const records=[m('a','笔记 #交易'),m('image','',{images:['image']}),m('doc','文稿',{form:'document'}),m('deleted','已删',{deleted:true}),m('deleted-doc','已删文稿',{form:'document',deleted:true})];
 assert.deepEqual(C.libraryStats(records),{total:3,notes:2,documents:1,textRecords:2});
 assert.deepEqual(C.libraryStats(records,{kind:'note'}),{total:2,notes:2,documents:0,textRecords:1});
 assert.equal(C.libraryStats(records,{tag:'交易'}).total,1);
 assert.equal(C.libraryStats([]).notes,0);
 assert.throws(()=>C.libraryStats(records,{start:'bad'}),/日期范围/);
});
test('local library search reports actual full matches above page limit and exact filters',()=>{
 const rows=Array.from({length:73},(_,i)=>m('a'+i,'交易纪律 #工作/交易',{created:new Date(now-i*60000).toISOString()}));
 rows.push(m('other','完全无关'),m('deleted','交易纪律',{deleted:true}),m('doc','交易纪律',{form:'document'}));
 const result=C.librarySearch(rows,{query:'交易纪律',kind:'note',tag:'工作',limit:10});
 assert.equal(result.eligible,73);assert.equal(result.matched,73);assert.equal(result.rows.length,10);assert.equal(result.partial,true);
 const last=C.librarySearch(rows,{query:'交易纪律',kind:'note',tag:'工作',limit:10,offset:70});
 assert.equal(last.matched,73);assert.equal(last.rows.length,3);assert.equal(new Set([...result.rows,...last.rows].map(x=>x.id)).size,13);
 assert.equal(C.librarySearch(rows,{query:'没有命中'}).matched,0);
 assert.equal(C.librarySearch(rows,{kind:'document'}).matched,1);
 assert.equal(C.librarySearch(rows,{kind:'note',tag:'工作',start:new Date(now-3*60000).toISOString(),end:new Date(now+1000).toISOString()}).matched,4);
});
test('natural questions distinguish local stats, workspace search, grounded thinking and ordinary questions',()=>{
 assert.deepEqual(C.routeQuestion('笔记区有多少条笔记'),{kind:'stats',target:'note'});
 assert.deepEqual(C.routeQuestion('文稿区有多少篇文稿？'),{kind:'stats',target:'document'});
 assert.equal(C.routeQuestion('检索全局内容').kind,'overview');
 assert.deepEqual(C.routeQuestion('查找关于交易纪律的笔记'),{kind:'search',query:'交易纪律',tag:'',target:'all'});
 assert.equal(C.routeQuestion('搜索#工作').tag,'工作');
 assert.equal(C.routeQuestion('我最近反复出现的是什么？').kind,'grounded');
 assert.equal(C.routeQuestion('总结最近一周的笔记').kind,'grounded');
 assert.equal(C.routeQuestion('如何做好笔记？').kind,'conversation');
 assert.equal(C.routeQuestion('检索全网的交易纪律文章').kind,'conversation');
 assert.equal(C.routeQuestion('什么是概率论？').kind,'conversation');
});

test('natural date ranges use local calendar boundaries and scope exact counts/searches',()=>{
 const n=+new Date(2027,0,1,13),yesterday=C.routeQuestion('查找昨天的笔记',n),count=C.routeQuestion('最近一周有多少条笔记',n);
 assert.equal(yesterday.kind,'search');assert.equal(yesterday.query,'');assert.equal(yesterday.start,+new Date(2026,11,31));assert.equal(yesterday.end,+new Date(2027,0,1));
 assert.equal(count.kind,'stats');assert.equal(count.start,+new Date(2026,11,26));assert.equal(count.end,+new Date(2027,0,2));
 assert.equal(C.questionDateRange('2026-12-01 至 2026-12-31',n).end,+new Date(2027,0,1));
});

test('writing uses shared library plan for note and document sources, strict total and current document exclusion',()=>{
 const rows=[m('doc','交易纪律文稿'+('甲'.repeat(5000)),{form:'document'}),m('current','交易纪律当前文稿',{form:'document'}),...Array.from({length:12},(_,i)=>m('n'+i,'交易纪律笔记'+('乙'.repeat(4000))))];
 const plan=C.writingLibraryPlan(rows,'结合我的笔记分析交易纪律',{exclude:['current']});
 assert.ok(plan.sources.some(s=>s.kind==='document'&&s.id==='doc'));assert.ok(!plan.sources.some(s=>s.id==='current'));assert.ok(plan.sources.length<=10&&plan.chars<=12000&&plan.sources.every(s=>s.text.length<=1500&&s.truncated));assert.ok(C.validate(rows,plan.sources));
 const result=C.localLibraryAnswer(rows,C.routeQuestion('查找关于交易纪律的文稿'));assert.ok(result.sources.some(s=>s.kind==='document'));
});
test('local query results and their original snippets are not implicitly sent as conversation history',()=>{
 const rows=[m('x','交易纪律 PRIVATE_LOCAL_NOTE')],route=C.routeQuestion('查找关于交易纪律的笔记'),result=C.localLibraryAnswer(rows,route);
 assert.ok(result.text.includes('PRIVATE'));assert.ok(result.sources.length);const history=C.historyPlan([{role:'user',content:'查找关于交易纪律的笔记'},{role:'assistant',content:result.text,local:true,sources:result.sources}],true);assert.doesNotMatch(JSON.stringify(history.messages),/PRIVATE_LOCAL_NOTE|PRIVATE\\_LOCAL/);assert.equal(history.sourceTurns,0);
});

test('tags and anchor-related questions are local tools with actual sources',()=>{
 const rows=[m('a','持续记录交易纪律 #工作/交易'),m('b','交易纪律与记录反馈 #工作/交易'),m('c','其他文字 #生活'),m('del','交易纪律 #工作/交易',{deleted:true})];
 assert.deepEqual(C.libraryTags(rows),[{tag:'工作/交易',count:2},{tag:'生活',count:1}]);
 assert.equal(C.routeQuestion('我有哪些标签').kind,'tags');
 const route=C.routeConversation('查找与这条笔记相关的记录',{},['a']);assert.equal(route.kind,'related');assert.deepEqual(route.anchorIds,['a']);
 const r=C.localLibraryAnswer(rows,route);assert.ok(r.sources.some(s=>s.id==='b'));assert.ok(!r.sources.some(s=>s.id==='a'||s.id==='del'));
 assert.match(C.localLibraryAnswer(rows,C.routeConversation('查找与这条笔记相关的记录')).text,/请先指定/);
});
test('natural local search continuation retrieves real next page, never sends old result to AI',()=>{
 const rows=Array.from({length:25},(_,i)=>m('n'+i,'交易纪律 '+i,{created:new Date(now-i*1000).toISOString()}));
 const first=C.localLibraryAnswer(rows,C.routeQuestion('查找关于交易纪律的笔记'));assert.equal(first.search.next,10);assert.equal(first.matched,25);
 const route=C.routeConversation('查看更多',{local:true,localSearch:first.search});assert.equal(route.offset,10);
 const second=C.localLibraryAnswer(rows,route);assert.equal(second.search.next,20);assert.match(second.text,/显示第 11–20 条/);assert.equal(new Set([...first.sources,...second.sources].map(s=>s.id)).size,20);
 const third=C.localLibraryAnswer(rows,C.routeConversation('查看更多',{local:true,localSearch:second.search}));assert.equal(third.sources.length,5);assert.equal(third.search.next,null);
 assert.throws(()=>C.cleanLocalSearch({...first.search,next:-2}),/分页信息/);
});
test('grounded plan accurately counts all eligible matches and obeys explicit date/tag range',()=>{
 const rows=Array.from({length:68},(_,i)=>m('n'+i,'交易纪律 #工作',{created:new Date(now-i*1000).toISOString()}));
 rows.push(m('outside','交易纪律 #生活'),m('old','交易纪律 #工作',{created:'2020-01-01T00:00:00Z'}));
 const broad=C.plan(rows,{mode:'related',question:'交易纪律'});assert.equal(broad.total,70);assert.equal(broad.sources.length,8);assert.ok(broad.limited);
 const scoped=C.groundedPlan(rows,'总结最近一周的笔记 #工作',{now});assert.equal(scoped.total,68);assert.equal(scoped.sources.length,8);assert.ok(scoped.sources.every(s=>!['outside','old'].includes(s.id)));
});

test('explicit whole-library analysis gets a truthful complete-scope plan instead of silent keyword truncation',()=>{
 const rows=Array.from({length:21},(_,i)=>m('n'+i,'笔记内容 '+i));
 const route=C.routeQuestion('分析全部笔记');assert.equal(route.complete,true);assert.equal(route.target,'note');assert.equal(route.mode,'all');const plan=C.groundedPlan(rows,'分析全部笔记');assert.equal(plan.total,21);assert.equal(plan.limited,true);
});
