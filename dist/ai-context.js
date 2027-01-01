// Local, deterministic context selection shared by the desktop validator and UI.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'));else root.FomoAIContext=factory(root.MemoCore);})(typeof globalThis!=='undefined'?globalThis:this,function(Core){
 'use strict';
 const MAX=10,TOTAL=12000,PER=4000,MODES=['manual','related','recent7','recent30','tag','yesterday','sameDay','all'];
 const active=m=>m&&!m.deleted&&typeof m.content==='string'&&m.content.trim();
 const short=m=>String(m.content||'').replace(/\s+/g,' ').trim().slice(0,120);
 function terms(q){
  const value=String(q||'').trim().slice(0,1000),stop=new Set(['请','帮我','帮','我','查找','找到','寻找','分析','整理','总结','回顾','哪些','什么','如何','是否','最近','关于','笔记','记录','内容','一下','相关','有没有','可以','思考','的','在','和','或','以及','this','the','about','find','my','notes','what','how']);
  const words=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('zh-CN',{granularity:'word'}).segment(value)].filter(w=>w.isWordLike).map(w=>w.segment):value.split(/\s+/);
  return [...new Set(words.map(w=>w.toLocaleLowerCase()).filter(w=>w.length>=2&&!stop.has(w)))].slice(0,16);
 }
 // Capability is local; not permission to send note contents to a model.
 function libraryScope(memos,{kind='all',tag='',start=null,end=null}={}){
  if(!['all','note','document'].includes(kind))throw Error('资料类型无效');
  function bound(value){if(value===null||value==='')return null;const n=typeof value==='number'?value:Date.parse(value);if(!Number.isFinite(n))throw Error('日期范围无效');return n;}
  const lo=bound(start),hi=bound(end);if(lo!==null&&hi!==null&&lo>hi)throw Error('日期范围无效');
  return (Array.isArray(memos)?memos:[]).filter(m=>m&&!m.deleted&&(kind==='all'||(kind==='document')===Core.isDocument(m))&&(!tag||Core.tagsOf(String(m.content||'')).some(t=>t===tag||t.startsWith(tag+'/')))&&(lo===null||Date.parse(m.created)>=lo)&&(hi===null||Date.parse(m.created)<hi));
 }
 function libraryStats(memos,scope={}){
  const rows=libraryScope(memos,scope),documents=rows.filter(Core.isDocument).length;
  return {total:rows.length,notes:rows.length-documents,documents,textRecords:rows.filter(active).length};
 }
 function librarySearch(memos,{query='',kind='all',tag='',start=null,end=null,offset=0,limit=10}={}){
  const scope={kind,tag,start,end},all=libraryScope(memos,scope),clean=String(query||'').trim().slice(0,500);
  offset=Math.max(0,Math.floor(Number(offset)||0));limit=Math.max(1,Math.min(50,Math.floor(Number(limit)||10)));
  const q=terms(clean).join(' ')||clean,found=q?Core.semanticSearch(all,q,{withTotal:true,offset,limit}):{total:all.length,rows:[...all].sort((a,b)=>String(b.created||'').localeCompare(String(a.created||''))).slice(offset,offset+limit).map(memo=>({memo,score:0,reasons:[]}))};
  return {eligible:all.length,matched:found.total,offset,limit,rows:found.rows.map(({memo,reasons})=>({id:memo.id,created:memo.created,updated:memo.updated,kind:Core.isDocument(memo)?'document':'note',title:Core.isDocument(memo)?Core.documentTitle(memo):short(memo)||'图片笔记',preview:short(memo),reasons})),partial:offset>0||offset+found.rows.length<found.total};
 }
 function questionDateRange(question,now=Date.now()){
  const q=String(question||''),today=new Date(now);today.setHours(0,0,0,0);
  const range=(start,end,phrase)=>({start:+start,end:+end,phrase});
  const day=(n)=>{const x=new Date(today);x.setDate(x.getDate()+n);return x;};
  const explicit=q.match(/(\d{4}-\d{1,2}-\d{1,2})\s*(?:至|到|~|～|—)\s*(\d{4}-\d{1,2}-\d{1,2})/u);
  const single=q.match(/\d{4}-\d{1,2}-\d{1,2}/u);
  const parseLocal=x=>{const [y,m,d]=x.split('-').map(Number),date=new Date(y,m-1,d);return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d?date:null;};
  if(explicit||single){const start=parseLocal((explicit||single)[explicit?1:0]),end=parseLocal((explicit||single)[explicit?2:0]);if(start&&end&&+start<=+end){end.setDate(end.getDate()+1);return range(start,end,(explicit||single)[0]);}}
  let m=q.match(/(?:最近|过去|近)\s*(\d{1,3})\s*天/u);
  if(m&&+m[1]>0&&+m[1]<=365)return range(day(1-Number(m[1])),day(1),m[0]);
  m=q.match(/(?:最近|过去|近)?(?:一周|七天|7天)/u);if(m)return range(day(-6),day(1),m[0]);
  m=q.match(/(?:最近|过去|近)(?:一个月|30天|三十天)/u);if(m)return range(day(-29),day(1),m[0]);
  m=q.match(/上周|本周|这周/u);if(m){const monday=day(-((today.getDay()+6)%7)),start=new Date(monday),end=new Date(monday);start.setDate(start.getDate()+(m[0]==='上周'?-7:0));end.setDate(end.getDate()+(m[0]==='上周'?0:7));return range(start,end,m[0]);}
  m=q.match(/上个月|上月|本月|这个月/u);if(m){const offset=/上/.test(m[0])?-1:0,start=new Date(today.getFullYear(),today.getMonth()+offset,1),end=new Date(today.getFullYear(),today.getMonth()+offset+1,1);return range(start,end,m[0]);}
  m=q.match(/昨天|昨日|今天|今日/u);if(m&&!/往年今日|那年今日/.test(q)){const offset=/昨天|昨日/.test(m[0])?-1:0;return range(day(offset),day(offset+1),m[0]);}
  return null;
 }
 function routeQuestion(question,now=Date.now()){
  const q=String(question||'').trim().replace(/[？?！!。]+$/u,'').trim(),plain=q.replace(/^(?:请问|请|帮我|麻烦你|能告诉我|告诉我|我想知道)\s*/u,'');
  if(!q)return {kind:'conversation'};
  if(/^(?:你(?:现在|目前)?(?:是否|可以|能否|能不能|能够|能|会)(?:访问|读取|查看|查询|检索|搜索|看到|读到|阅读)(?:我(?:的)?|本机|当前|所有|全部|FOMO[的 ]*)?(?:笔记(?:库|和文稿)?|文稿(?:库)?|工作区(?:内容)?|资料库|知识库|记录)(?:吗|么)?|(?:是否|可以|能否|能不能|能够|能)(?:访问|读取|查看|查询|检索|搜索|看到|读到|阅读)(?:我(?:的)?|本机|当前|所有|全部)?(?:笔记(?:库|和文稿)?|文稿(?:库)?|工作区(?:内容)?|资料库|知识库|记录)(?:吗|么)?|(?:检查|查看|了解)(?:一下)?(?:当前|本机|我的)?工作区)$/iu.test(plain))return {kind:'overview',capability:true};
  if(/^(?:(?:我(?:的)?|FOMO|fomo|本机|当前)?(?:笔记库|笔记区|笔记|文稿库|资料库)?(?:里|中|内)?(?:有|共有|一共)?(?:哪些|多少(?:个)?|什么)标签|(?:列出|查看|显示|查询|检索)(?:我(?:的)?|全部|所有)?标签)$/iu.test(plain))return {kind:'tags'};
  if(/(?:这(?:条|几条|些)|当前|所选|已引用|上述|刚才的).{0,15}(?:笔记|文稿|记录|资料)/.test(q)&&/(?:查找|检索|搜索|找出|找一下|看|查看|发现).{0,24}(?:相关|类似|关联|相似)|(?:相关|类似|关联|相似).{0,12}(?:笔记|记录)/.test(q)&&!/分析|总结|梳理|比较|提炼/.test(q))return {kind:'related'};

  if(/^(?:(?:我(?:的)?|FOMO|fomo|本机|当前)?(?:笔记区|笔记库|笔记|文稿区|文稿库|文稿|记录库|全部记录|全库|资料库)(?:中|里|内)?(?:现在|目前|一共|总共|共有|总计)?(?:有|保存了|记录了)?(?:多少|几)(?:条|篇|个)?(?:笔记|文稿|记录|内容)?|我(?:的)?(?:一共|总共|现在|目前)?(?:有|记录了)(?:多少|几)(?:条|篇|个)?(?:笔记|文稿|记录))$/iu.test(plain)){
   const target=/文稿/.test(plain)&&!/笔记/.test(plain)?'document':/笔记/.test(plain)&&!/文稿/.test(plain)?'note':'all';return {kind:'stats',target};
  }
  const personal=/笔记|文稿|记录|工作区|知识库|资料库|全库|全局内容|我的想法|我之前|我过去|我最近|自己的想法|往年今日|那年今日|昨日回声|#[^\s#]+/.test(q);
  const workspace=/工作区|知识库|资料库|笔记库|文稿库|笔记区|文稿区|全库|全局内容|我的(?:全部)?(?:笔记|文稿|记录|资料|内容)|所有(?:笔记|文稿|记录|内容)|全部(?:笔记|文稿|记录|内容)/u.test(q),ownWriting=/我.{0,12}(?:都写了|写过|记录过|记了|关注过|在关注|在研究|写了些|记过)/u.test(q),noWeb=!/全网|互联网|网站|网页|联网|网上|在线搜索/.test(q),datesForScope=questionDateRange(q,now),topicScope={target:/仅(?:文稿|文章)|文稿区|文稿库|(?:所有|全部)文稿/.test(q)&&!/笔记/.test(q)?'document':/仅笔记|笔记区|笔记库|(?:所有|全部)笔记/.test(q)&&!/文稿/.test(q)?'note':'all',...((q.match(/#([^\s#，。；？！]+)/u)||[])[1]?{tag:q.match(/#([^\s#，。；？！]+)/u)[1]}:{}),...(datesForScope?{start:datesForScope.start,end:datesForScope.end,rangeLabel:datesForScope.phrase}:{})};
  if(workspace&&!ownWriting&&!/我的|我(?:的)?(?:笔记|记录|工作区|资料)|本机|当前|FOMO/i.test(q)&&/^(?:如何|怎么|怎样|什么是|能否)(?:建立|创建|搭建|设计|设置|使用|管理|维护|利用)?(?:一个|个人|自己的)?(?:工作区|知识库|资料库)/.test(plain))return {kind:'conversation'};
  const thematic=/(?:哪些|什么|几个|主要|大致|常见|高频|反复|分布|梳理|归纳|总结|整理|概览|地图|分类).{0,8}(?:主题|话题|方向|领域|议题)|(?:主题|话题|方向|领域|议题).{0,10}(?:有哪些|是什么|分布|统计|概览|地图|分类)|(?:都写了|写过|记录了|记过)(?:些)?(?:什么|哪些)/u.test(q);
  if(noWeb&&(workspace||ownWriting)&&thematic&&!/如何(?:建立|创建|搭建|设计)|怎么(?:建立|创建|搭建|设计)|什么是/.test(q))return {kind:'topics',...topicScope};
  if(noWeb&&workspace&&/(?:多少|几条|几篇|数量|总数)/.test(q)&&!/如何|应该|计划|建议|如果/.test(q)&&/有|写|记录|统计|计数/.test(q))return {kind:'stats',...topicScope};
  const explicit=/^(?:搜索|检索|查找|找出|找一下|搜一下|查一下|查询|找找|帮我找)/u.test(plain);
  if(explicit&&personal&&!/全网|互联网|网站|网页|联网|网上|在线搜索/.test(q)&&!/总结|分析|梳理|提炼|归纳|复盘|对比|建议|解释/.test(q)){
   const target=/仅(?:文稿|文章)|文稿区|文稿库/.test(q)?'document':/仅笔记|笔记区/.test(q)?'note':'all';const dates=questionDateRange(q,now);
   const tag=(q.match(/#([^\s#，。；？！]+)/u)||[])[1]||'';
   let term=plain.replace(/^(?:搜索|检索|查找|找出|找一下|搜一下|查一下|查询|找找|帮我找)\s*/u,'').replace(/(?:我的|我之前的|我过去的|本机|当前|FOMO|fomo)/gu,'').replace(/(?:笔记区|笔记库|文稿区|文稿库|工作区(?:内容)?|知识库|资料库|全库|全局内容|全部内容|所有笔记|所有记录|全部记录|笔记|文稿|记录)(?:中|里|内)?/gu,'').replace(/(?:中关于|里关于|关于|有关|相关|的内容|的|一下)/gu,'').replace(/#[^\s#，。；？！]+/gu,'').trim();
   if(dates)term=term.replace(dates.phrase,'').trim();if(/^(?:全局|全部|所有|内容|全库)?$/.test(term))term='';
   return {kind:term||tag||dates?'search':'overview',query:term,tag,target,...(dates?{start:dates.start,end:dates.end,rangeLabel:dates.phrase}:{})};
  }
  const dates=questionDateRange(q,now);if(dates&&/笔记|文稿|记录/.test(q)&&/多少|几条|几篇/.test(q)&&/有|写了|记录了|保存了/.test(q)&&!/应该|建议|假设|计划|如果/.test(q)){return {kind:'stats',target:/文稿/.test(q)&&!/笔记/.test(q)?'document':/笔记/.test(q)&&!/文稿/.test(q)?'note':'all',start:dates.start,end:dates.end,rangeLabel:dates.phrase};}const grounded=/工作区|知识库|我的(?:笔记|记录|文稿|想法|资料|内容)|我(?:过去|之前|最近|曾经|以前)|笔记库|文稿库|笔记区|文稿区|全库|资料库|全局内容|(?:全部|所有|所有的|整个)(?:笔记|记录|文稿)|结合(?:笔记|记录|文稿)|(?:最近|昨日|昨天|本周|本月|过去|近期).{0,15}(?:笔记|记录|文稿|想法)|往年今日|那年今日|昨日回声|(?:笔记|记录|文稿)(?:中|里面|里)|这些(?:笔记|记录)/.test(q);if(workspace&&noWeb&&/(?:阅读|读完|读一遍|浏览|总结|梳理|分析|回顾|看看|查阅).{0,12}(?:工作区|知识库|资料库|全库|全局内容)/.test(q)&&!/(?:关于|有关|涉及|包含|提到|关键词|查找|搜索)/.test(q)){return {kind:'grounded',mode:'all',complete:true,...topicScope};}if(grounded&&/回顾|复盘|为什么|如何|总结|分析|对比|梳理|提炼|关联|反复|想法|洞察|我的|我曾|阅读|读一下|看看|浏览|查阅|找出|发现|理解|往年今日|那年今日|昨日回声/.test(q)&&!/全网|互联网|网站|网页|联网|网上/.test(q))return {kind:'grounded',mode:/(?:全部|所有|全库|全局|完整范围|整个)(?:的)?(?:笔记|记录|文稿|内容|资料)/.test(q)?'all':automaticMode(q),...(/(?:全部|所有|全库|全局|完整范围|整个)(?:的)?(?:笔记|记录|文稿|内容|资料)/.test(q)?{complete:true}:{}),...((q.match(/#([^\s#，。；？！]+)/u)||[])[1]?{tag:q.match(/#([^\s#，。；？！]+)/u)[1]}:{}),...(dates?{start:dates.start,end:dates.end,rangeLabel:dates.phrase}:{}),...(/仅文稿|文稿区|文稿库|(?:所有|全部)文稿/.test(q)&&!/笔记/.test(q)?{target:'document'}:/仅笔记|笔记区|(?:所有|全部)笔记/.test(q)&&!/文稿/.test(q)?{target:'note'}:{})};
  return {kind:'conversation'};
 }
 function fullWorkspaceCall(route){const date=n=>{const d=new Date(n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};return {action:'analyze',query:'',target:route?.target||'all',tag:route?.tag||'',start:route?.start!==undefined?date(route.start):'',end:route?.end!==undefined?date(route.end-1):'',whole:true};}
 function cleanLocalSearch(value){
  if(!value||typeof value!=='object'||Object.keys(value).some(k=>!['query','tag','target','start','end','offset','next'].includes(k))||typeof value.query!=='string'||value.query.length>500||typeof value.tag!=='string'||value.tag.length>150||!['all','note','document'].includes(value.target)||!Number.isSafeInteger(value.offset)||value.offset<0||value.offset>1000000||(value.next!==null&&(!Number.isSafeInteger(value.next)||value.next<=value.offset||value.next>1000000))||['start','end'].some(k=>value[k]!==undefined&&!Number.isFinite(value[k]))||(value.start!==undefined&&value.end!==undefined&&value.start>value.end))throw Error('本机检索分页信息无效');
  return {...value};
 }
 function routeConversation(question,prior={},anchorIds=[]){
  const q=String(question||'').trim().replace(/[？?。！]+$/u,'');
  if(/^(?:查看更多|下一页|再看一些|继续搜索|更多结果|查看更多结果)$/u.test(q)&&prior?.local===true&&prior.localSearch){
   const previous=cleanLocalSearch(prior.localSearch);if(previous.next!==null){const {next,offset,...scope}=previous;return {kind:'search',...scope,offset:next};}
  }
  const route=routeQuestion(question);if(route.kind==='related')return {...route,anchorIds:[...new Set(anchorIds.length?anchorIds:prior?.local?(prior.sources||prior.localSources||[]).map(s=>s.id):[])].slice(0,MAX).filter(id=>typeof id==='string'&&id&&id.length<=200)};
  return route;
 }
 function libraryRelated(memos,ids,{exclude=[],limit=10}={}){
  const all=libraryScope(memos).filter(active),anchors=[...new Set(ids||[])].slice(0,MAX),denied=new Set([...anchors,...exclude]),known=new Set(all.map(m=>m.id)),missing=anchors.filter(id=>!known.has(id)),ranked=new Map();
  for(const id of anchors.filter(id=>known.has(id)))for(const r of Core.recommendMemos(all,id,{limit:50,minimum:.12})){
   if(denied.has(r.memo.id))continue;const old=ranked.get(r.memo.id);if(!old||r.similarity>old.similarity)ranked.set(r.memo.id,r);
  }
  const rows=[...ranked.values()].sort((a,b)=>b.similarity-a.similarity||String(b.memo.created).localeCompare(String(a.memo.created))),max=Math.max(1,Math.min(50,Math.floor(Number(limit)||10)));
  return {missing,matched:rows.length,partial:rows.length>max,rows:rows.slice(0,max).map(({memo,reasons})=>({id:memo.id,created:memo.created,updated:memo.updated,kind:Core.isDocument(memo)?'document':'note',title:Core.isDocument(memo)?Core.documentTitle(memo):short(memo),preview:short(memo),reasons}))};
 }
 function libraryTags(memos,scope={}){
  const counts=new Map();for(const m of libraryScope(memos,scope))for(const tag of new Set(Core.tagsOf(String(m.content||''))))counts.set(tag,(counts.get(tag)||0)+1);
  return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'zh-CN')).map(([tag,count])=>({tag,count}));
 }
 function groundedPlan(memos,question,{ids=[],excluded=[],now=Date.now(),expansion=[]}={}){
  const route=routeQuestion(question,now);if(route.kind!=='grounded')return plan(memos,{mode:'manual',ids,excluded,now});
  if(ids.length)return plan(memos,{mode:'manual',question,ids,excluded,now});
  if(route.tag||route.start!==undefined||route.target){
   const filtered=libraryScope(memos,{kind:route.target||'all',tag:route.tag||'',start:route.start??null,end:route.end??null});
   const selected=plan(filtered,{mode:'all',question,excluded,now,sample:true});
   return {...selected,sources:selected.sources.map(s=>({...s,reason:route.tag?'#'+route.tag:route.rangeLabel||'指定资料范围'}))};
  }
  const extra=Array.isArray(expansion)?expansion.filter(v=>typeof v==='string'&&v.length>=2&&v.length<=40&&!/[\r\n]/.test(v)).slice(0,8):[];return plan(memos,{mode:route.mode,question:route.mode==='related'&&extra.length?[...terms(question),...extra].join(' '):question,excluded,now,sample:['recent7','recent30'].includes(route.mode)});
 }
 function localLibraryAnswer(memos,route){
  if(!route||!['stats','search','overview','tags','related'].includes(route.kind))return null;
  const scope={kind:route.target||'all',tag:route.tag||'',start:route.start??null,end:route.end??null};
  const stats=libraryStats(memos,scope),prefix=route.rangeLabel?route.rangeLabel+'，':'目前';
  if(route.kind==='tags'){const tags=libraryTags(memos,scope);return {kind:'tags',text:tags.length?'目前共有 **'+tags.length+' 个标签**。'+(tags.length>20?'（先显示最常用的 20 个）':'')+'\n\n'+tags.slice(0,20).map(({tag,count})=>'- #'+tag.replace(/[\\*_[\]<>!]/g,'\\$&')+' · '+count+' 条').join('\n'):'目前还没有标签。',sources:[]};}
  if(route.kind==='related'&&!(route.anchorIds||[]).length)return {kind:'related',text:'请先指定一条笔记或文稿作为查找依据，可以用 @ 引用，也可以从刚才的查询结果继续。',sources:[]};
  if(route.kind==='stats'){
   const target=route.target==='note'?'笔记':route.target==='document'?'文稿':'记录',count=route.target==='note'?stats.notes:route.target==='document'?stats.documents:stats.total;
   return {kind:'stats',text:prefix+'有 **'+count+'** '+(target==='文稿'?'篇':'条')+target+'。',sources:[]};
  }
  if(route.kind==='overview')return {kind:'overview',text:'笔记库目前有 **'+stats.notes+' 条笔记**、**'+stats.documents+' 篇文稿**。可以直接告诉我想查的主题、标签或时间范围。系统可在本机查询、检索和分析这些资料；只有明确授权后才把选定原文交给当前 AI 服务，原记录不会被修改。',sources:[]};
  const result=route.kind==='related'?libraryRelated(memos,route.anchorIds,{limit:10}):librarySearch(memos,{...scope,query:route.query,limit:10,offset:route.offset||0}),map=new Map(libraryScope(memos,scope).map(m=>[m.id,m]));if(result.missing?.length)return {kind:'related',text:'部分基准记录已不可用，请重新指定后再查找。',sources:[]};
  const clean=text=>String(text||'').replace(/[\\`*_[\]<>!#]/g,'\\$&').replace(/\s+/g,' ').trim();
  const sources=result.rows.map(row=>{const m=map.get(row.id);return {id:row.id,created:String(row.created||''),updated:String(row.updated||''),kind:row.kind,content:row.preview||row.title,truncated:String(m?.content||'').length>row.preview.length};});
  let text='找到 **'+result.matched+' 条'+(route.target==='document'?'文稿':route.target==='note'?'笔记':'相关记录')+'**'+(route.offset?'（显示第 '+(route.offset+1)+'–'+(route.offset+result.rows.length)+' 条）':result.partial?'（先显示 '+result.rows.length+' 条）':'')+'。';
  if(!result.matched||!result.rows.length)return {kind:route.kind,text:result.matched?'当前没有更多结果。':text+'\n\n换一个关键词，或放宽日期与标签范围再试。',sources:[]};
  text+='\n\n'+result.rows.map((row,i)=>'- ['+(i+1)+'] '+clean(row.title)).join('\n');
  return {kind:route.kind,text,sources,matched:result.matched,eligible:result.eligible,partial:result.partial,...(route.kind==='search'?{search:{query:route.query||'',tag:route.tag||'',target:route.target||'all',...(route.start!==undefined?{start:route.start}:{}),...(route.end!==undefined?{end:route.end}:{}),offset:route.offset||0,next:(route.offset||0)+sources.length<result.matched?(route.offset||0)+sources.length:null}}:{})};
 }
 function writingLibraryPlan(memos,question,{priorIds=[],exclude=[],expansion=[]}={}){
  const route=routeQuestion(question);if(route.kind!=='grounded')return null;
  if(!Array.isArray(priorIds)||priorIds.length>MAX||priorIds.some(id=>typeof id!=='string'||!id||id.length>200))throw Error('关联资料范围无效');
  const ids=[...new Set(priorIds)].filter(id=>!exclude.includes(id));
  const selected=groundedPlan(memos,question,{ids,excluded:exclude,expansion}),per=Math.min(1500,Math.floor(TOTAL/Math.max(1,selected.sources.length))),map=new Map((Array.isArray(memos)?memos:[]).filter(active).map(m=>[m.id,m]));
  const sources=selected.sources.map(source=>({...source,text:source.text.slice(0,per),truncated:source.truncated||source.text.length>per,title:Core.documentTitle(map.get(source.id))}));
  return {...selected,sources,chars:sources.reduce((n,m)=>n+m.text.length,0),limited:selected.limited||sources.some(s=>s.truncated)};
 }
 function automaticMode(question){const q=String(question||'').trim();if(!q)return 'manual';if(/那年今日|往年今日|历史上的今天/.test(q))return 'sameDay';if(/昨天|昨日/.test(q)&&/记录|笔记|回顾|复盘|想法|回声/.test(q))return 'yesterday';if(/最近|近期|过去|本周|这周|一周|七天|7天|本月|一个月|30天/.test(q)&&/记录|笔记|反复|回顾|复盘|主题|思考|想法/.test(q))return /本月|一个月|30天/.test(q)?'recent30':'recent7';return 'related';}
 function plan(memos,{mode='manual',question='',ids=[],excluded=[],tag='',now=Date.now(),sample=false}={}){
  if(!MODES.includes(mode))throw Error('未知 AI 上下文范围');
  const all=(Array.isArray(memos)?memos:[]).filter(active),index=new Map(all.map(m=>[m.id,m])),selected=[],seen=new Set(),excludedSet=new Set(excluded);
  const missing=[];
  for(const id of [...new Set(ids)].slice(0,MAX)){const m=index.get(id);if(!m){missing.push(id);continue;}seen.add(id);selected.push({m,reason:'主动引用'});}
  let ranked=[],relatedTotal=null;
  if(mode==='related'){const q=terms(question);if(q.length){const found=Core.semanticSearch(all.filter(m=>!seen.has(m.id)&&!excludedSet.has(m.id)),q.join(' '),{limit:50,withTotal:true});relatedTotal=found.total;ranked=found.rows.map(r=>({m:r.memo,reason:r.reasons[0]||'关键词匹配'}));}}
  else if(mode==='all'){ranked=all.map(m=>({m,reason:'全库时间抽样'}));}
  else if(mode==='tag'&&tag){ranked=all.filter(m=>Core.tagsOf(m.content).some(t=>t===tag||t.startsWith(tag+'/'))).map(m=>({m,reason:'#'+tag}));}
  else if(mode==='recent7'||mode==='recent30'){const since=now-(mode==='recent7'?7:30)*86400000;ranked=all.filter(m=>Date.parse(m.created)>=since&&Date.parse(m.created)<=now).map(m=>({m,reason:mode==='recent7'?'最近 7 天':'最近 30 天'}));}
  else if(mode==='yesterday'){const end=new Date(now);end.setHours(0,0,0,0);const start=new Date(end);start.setDate(start.getDate()-1);ranked=all.filter(m=>Date.parse(m.created)>=+start&&Date.parse(m.created)<+end).map(m=>({m,reason:'昨日记录'}));}
  else if(mode==='sameDay'){const d=new Date(now);ranked=all.filter(m=>{const p=new Date(m.created);return p.getFullYear()<d.getFullYear()&&p.getMonth()===d.getMonth()&&p.getDate()===d.getDate();}).map(m=>({m,reason:'往年今日'}));}
  if(mode!=='related')ranked.sort((a,b)=>String(b.m.created).localeCompare(String(a.m.created)));
  const eligible=ranked.filter(row=>!seen.has(row.m.id)&&!excludedSet.has(row.m.id)),available=relatedTotal??eligible.length;
  const slots=Math.min(8,MAX-selected.length),even=sample||mode==='all';const taken=even&&mode!=='related'&&eligible.length>slots&&slots>1?Array.from({length:slots},(_,i)=>eligible[Math.round(i*(eligible.length-1)/(slots-1))]):eligible.slice(0,slots);
  for(const row of taken){selected.push(row);seen.add(row.m.id);}
  const per=Math.min(PER,Math.floor(TOTAL/Math.max(1,selected.length)));
  const sources=selected.map(({m,reason})=>({id:m.id,updated:m.updated,created:m.created,kind:Core.isDocument(m)?'document':'note',text:m.content.slice(0,per),truncated:m.content.length>per,reason}));
  return {sources,missing,total:available,limited:available>Math.min(8,MAX-ids.length)||sources.some(s=>s.truncated),chars:sources.reduce((sum,s)=>sum+s.text.length,0)};
 }
 function validate(memos,sources){
  if(!Array.isArray(sources)||sources.length>MAX)throw Error('AI 上下文无效');
  const map=new Map((Array.isArray(memos)?memos:[]).filter(active).map(m=>[m.id,m])),seen=new Set();let chars=0;
  for(const source of sources){const m=map.get(source?.id);if(!m||seen.has(source.id)||m.updated!==source.updated||typeof source.text!=='string'||source.text.length<1||source.text.length>PER||m.content.slice(0,source.text.length)!==source.text)throw Error('引用的记录已变化或不可用，请重新确认资料');seen.add(source.id);chars+=source.text.length;}
  if(chars>TOTAL)throw Error('引用资料超出长度限制');return true;
 }
 function metadata(sources){return sources.map(s=>({id:s.id,updated:s.updated,created:s.created,kind:s.kind,content:short({content:s.text}),truncated:s.truncated===true}));}
 const EVIDENCE_MARKER='\n\n本次引用的笔记：\n',MAX_MESSAGE=60000;
 function recordHeader(s,i){return '['+(i+1)+'] '+(s.kind==='document'?'文稿':'笔记')+' '+Core.memoDateLabel(s.created)+(s.truncated?'（截取）':'')+'\n';}
 function records(sources){return sources.map((s,i)=>recordHeader(s,i)+s.text).join('\n\n');}
 function conversationInput(question,sources){let content=String(question||''),snapshot=[];if(sources.length){content+=EVIDENCE_MARKER;for(const [i,source]of sources.entries()){if(i)content+='\n\n';content+=recordHeader(source,i);const offset=content.length;content+=source.text;snapshot.push({...metadata([source])[0],offset,sentChars:source.text.length});}}if(content.length>MAX_MESSAGE)throw Error('问题与引用资料合计超过 60,000 字，请精简问题或减少资料。');return {content,metadata:snapshot};}
 function validateWire(memos,sources,messages){validate(memos,sources);const final=Array.isArray(messages)?messages.at(-1):null;if(final?.role!=='user'||typeof final.content!=='string'||!final.content.trim()||final.content.length>MAX_MESSAGE)throw Error('本次问题或实际发送内容超出安全范围');if(sources.length&&!final.content.endsWith(EVIDENCE_MARKER+records(sources)))throw Error('本次实际发送文字与所选来源不一致，请重新核对');return true;}
 function historyPlan(turns,includeEvidence=false){const rows=(Array.isArray(turns)?turns:[]).slice(-16);let sourceTurns=0,sourceChars=0,includedTurns=0,includedChars=0;const messages=rows.map(item=>{const role=item.role,raw=String(item.content||'');if(role!=='user')return {role,content:item.local===true?'先前已完成本机查询，原始结果未作为本轮远端资料发送。':raw};const known=typeof item.question==='string'&&item.question.trim(),idx=raw.indexOf(EVIDENCE_MARKER,known?Math.min(item.question.length,raw.length):0),prefix=idx>=0?raw.slice(0,idx):raw,question=known?item.question:idx>=0?prefix.split('\n\n本次主动附加的个人背景')[0].split('\n\n本次洞察范围')[0]:raw;const scopeAt=idx>=0?prefix.indexOf('\n\n本次洞察范围：',known?Math.min(item.question.length,prefix.length):0):-1;let content=question;if(scopeAt>=0&&prefix.length-scopeAt<=1500)content+='\n\n历史洞察范围（非本轮资料）：'+prefix.slice(scopeAt+'\n\n本次洞察范围：'.length);if(idx>=0){const excerpt=raw.slice(idx+EVIDENCE_MARKER.length);if(excerpt){sourceTurns++;sourceChars+=excerpt.length;if(includeEvidence&&content.length+EVIDENCE_MARKER.length+excerpt.length<=MAX_MESSAGE){content+=EVIDENCE_MARKER+excerpt;includedTurns++;includedChars+=excerpt.length;}}}return {role,content};});return {messages,sourceTurns,sourceChars,includedTurns,includedChars};}

 function skillPlan(memos,id,now=Date.now()){const notes=(Array.isArray(memos)?memos:[]).filter(m=>active(m)&&!Core.isDocument(m)&&Number.isFinite(Date.parse(m.created))&&Date.parse(m.created)<=now).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)||a.id.localeCompare(b.id)),today=new Date(now);today.setHours(0,0,0,0);const recent=notes.filter(m=>Date.parse(m.created)>=now-30*86400000),past=notes.filter(m=>Date.parse(m.created)<+today),ids=[],seen=new Set();const add=m=>{if(m&&!seen.has(m.id)&&ids.length<MAX){seen.add(m.id);ids.push(m.id);}};const addRelated=(anchor,limit=4)=>{if(!anchor)return;for(const row of Core.recommendMemos(notes,anchor.id,{limit,minimum:.12}))add(row.memo);};const daily=(pool,salt)=>{if(!pool.length)return null;const seed=String(today.getFullYear())+'-'+today.getMonth()+'-'+today.getDate()+'-'+salt;let hash=2166136261;for(const c of seed)hash=Math.imul(hash^c.charCodeAt(0),16777619);return pool[(hash>>>0)%pool.length];};if(id==='echo'){const anchor=daily(past,'echo');add(anchor);addRelated(anchor,4);}else if(id==='dream'){const anchor=daily(recent.length?recent:notes,'dream');add(anchor);addRelated(anchor,2);}else if(id==='anniversary'){const d=new Date(now),same=notes.filter(m=>{const p=new Date(m.created);return p.getFullYear()<d.getFullYear()&&p.getMonth()===d.getMonth()&&p.getDate()===d.getDate();});for(const m of same.slice(0,5))add(m);if(same.length)for(const m of recent.slice(0,3))add(m);}else if(id==='knowledge'){add(daily(recent.length?recent:notes,'knowledge'));}else if(id==='happiness'){for(const m of recent.slice(0,5))add(m);if(recent.length)addRelated(recent[0],3);}else if(id==='behavior'){for(const m of recent.slice(0,6))add(m);if(recent.length)addRelated(recent[0],4);}return ids;}
 function editIntent(question,hasTarget=false){
  const q=String(question||'').trim();if(!q)return '';
  if(/(?:权限|授权).{0,14}(?:写入|写回|修改|替换)|(?:写入|写回|修改|替换).{0,14}(?:权限|授权)|如何.{0,8}开启.{0,8}权限/.test(q))return 'permission';
  if(/^(?:请|帮我|现在)?(?:撤销|撤回|恢复).{0,16}(?:刚才|上次|本次)?(?:写回|写入|替换|修改)(?:原文|笔记|文稿)?[。！]?$/u.test(q))return 'undo';
  if(/如何|怎么|怎样|是否可以|能否|为什么/.test(q)&&!/(?:帮我|请直接|现在)/.test(q))return '';
  const scoped=hasTarget||/笔记|文稿|原文|原内容|工作区|这条|那条|这篇|那篇|刚才的|上一条|全文|引用/.test(q);
  if(!scoped)return '';
  // Creating a separate artifact is never consent to overwrite the source.
  if(/另存为|新建(?:一条|一篇)?(?:笔记|文稿)|保存(?:为|成)(?:一条|一篇)?(?:新)?(?:笔记|文稿)|保存到(?:新|另一|其他)/.test(q)&&!/(?:替换|写回)原/.test(q))return '';
  const writeVerbs='写回|替换|覆盖|应用到|保存到|更新原|直接(?:保存|修改|应用)';
  const writeTail='(?!失败|成功|问题|流程|功能|权限|机制|设置|逻辑|操作|后的|过的|的|是否|历史|记录|建议|方案)';
  const writeAction=new RegExp('(?:^|[，。；：\\n！？]|请(?:你)?|帮我|麻烦(?:你)?|我想|我需要|替我|现在|确认|然后|之后|并且|并|再|后|直接)\\s*(?:直接)?(?:'+writeVerbs+')'+writeTail);
  const targetWrite=new RegExp('(?:把|将|按|按照|根据)(?:[^。；！？]{1,100})(?:直接)?(?:'+writeVerbs+')'+writeTail);
  if(writeAction.test(q)||targetWrite.test(q))return 'write';
  // A selected reference is context, not itself authorization to reinterpret
  // nouns/descriptions (e.g. '修改后的分支问题') as an edit request.
  const verbs='润色|改写|重写|修改|编辑|优化|纠错|重新排版|排版|精简|扩写|完善|整理|翻译';
  const tail='(?!后的|后续|前的|过的|的|方案|意见|建议|方式|方法|记录|历史|过程|权限|状态|问题|规范)';
  const action=new RegExp('(?:^|[，。；：\\n！？]|请(?:你)?|帮我|麻烦(?:你)?|我想|我需要|替我|直接|现在|再|继续)\\s*(?:'+verbs+')'+tail);
  const objectAction=new RegExp('(?:把|将|对|针对|为|给|^)(?:[^。；！？]{0,55})(?:这条笔记|那条笔记|原笔记|笔记|原文稿|文稿|原文|原内容|全文|选区|这段|这篇)(?:[^。；！？]{0,35})(?:进行|做)?(?:'+verbs+')'+tail);
  if(action.test(q)||objectAction.test(q))return 'revise';
  return '';
 }
 function editFollowup(question){return /^(?:请|帮我|现在|直接|请直接|帮我直接|好的|好|确认)*[，、\s]*(?:替换|写回|应用|保存|覆盖)(?:到|为)?(?:原笔记|原文稿|原文|原内容|这条笔记|这篇文稿|刚才的原文|当前原文|全文|当前文稿)?(?:吧|即可|就好)?[。！!\s]*$/u.test(String(question||'').trim());}
 function editRefersToPrior(question){const q=String(question||'').trim();return !/另一|另外|其他|不同的|名为|标题为|题为/.test(q)&&(editFollowup(q)||/(?:这|那|当前|刚才|上述|上面)(?:条|篇|份|个|的)?(?:笔记|文稿|原文|内容)|(?:原笔记|原文稿|原内容)(?:重新|润色|改写|修改|优化)|(?:润色|改写|修改|编辑|优化|整理|精简|扩写|重写)(?:一下)?(?:原笔记|原文稿|原文|原内容)(?:[。！]|$)/.test(q));}
 function editTargetsCurrentDocument(question){const q=String(question||'');return /本文|当前文稿|本篇文稿|当前选区|选中文本|选区|全文|此文稿/.test(q)&&!/笔记(?:的)?全文|引用文稿(?:的)?全文|参考文稿(?:的)?全文|(?:编辑|修改|替换|写回)引用文稿/.test(q);}
 function editRefinement(question){const q=String(question||'').trim();return !/另一|另外|其他|不同的|名为|标题为|题为|另存为|新建|保存为|保存成|保存到新|(?:修改|编辑|润色|改写|优化|重写)后的/.test(q)&&/^(?:请|帮我|能否|可以|再|继续|稍微|更|还要|还需|把它|这版|候选|修改稿|刚才的建议|将候选|将这版|让它|让文字|把内容|把措辞|删掉|去掉|增加|补充|保留|缩短|压缩|不要|减少|调整|改成|改得|改为)?[，、\s]*(?:再|继续|稍微|更|还|把它|把这版|候选|修改稿|刚才的建议)?[，、\s]*(?:润色|精简|简洁|简短|自然|具体|正式|口语|流畅|准确|客观|优化|修改|改写|重写|调整|缩短|压缩|补充|扩充|丰富|加上|增加|删除|删掉|去掉|保留|不要|减少|改成|改得|改为)(?!后的|后续|方案|意见|建议|方式|方法|记录|历史|过程|权限|状态|问题|规范)/.test(q);}
 return {editRefinement,editTargetsCurrentDocument,editRefersToPrior,editFollowup,editIntent,plan,validate,metadata,records,conversationInput,validateWire,historyPlan,terms,automaticMode,skillPlan,libraryScope,libraryStats,librarySearch,questionDateRange,routeQuestion,localLibraryAnswer,writingLibraryPlan,groundedPlan,libraryTags,libraryRelated,routeConversation,cleanLocalSearch,fullWorkspaceCall,MAX,TOTAL,PER};
});
