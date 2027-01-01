'use strict';
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const Context=require('../dist/ai-context.js'),Core=require('../dist/core.js'),Topic=require('../dist/topic-map.js');
const LIMIT=25_000_000;
const escape=s=>String(s||'').replace(/[\\`*_[\]<>!#]/g,'\\$&').replace(/\s+/g,' ').trim();
function topicResult(memos,route){
 const scope={kind:route.target||'all',tag:route.tag||'',start:route.start??null,end:route.end??null};
 const rows=Context.libraryScope(memos,scope),stats=Context.libraryStats(memos,scope),texts=rows.filter(m=>String(m.content||'').trim());
 const base='工作区共有 **'+stats.notes+' 条笔记、'+stats.documents+' 篇文稿**。';
 if(!rows.length)return {kind:'topics',text:'所选范围内还没有记录。',sources:[]};
 if(!texts.length)return {kind:'topics',text:base+'\n\n其中没有可用于文字主题分析的内容。',sources:[]};
 const sourceIndex=new Map(),sources=[],byId=new Map(rows.map(m=>[m.id,m]));
 const cite=ids=>{const out=[];for(const id of ids){if(!byId.has(id))continue;if(!sourceIndex.has(id)&&sources.length<10){const m=byId.get(id),raw=String(m.content||''),content=raw.replace(/\s+/g,' ').trim().slice(0,120)||'图片笔记';sources.push({id:m.id,created:String(m.created||''),updated:String(m.updated||''),kind:Core.isDocument(m)?'document':'note',content,truncated:raw.length>content.length});sourceIndex.set(id,sources.length);}const i=sourceIndex.get(id);if(i)out.push('['+i+']');if(out.length===2)break;}return out.join(' ');};
 const tags=Context.libraryTags(rows),tagLines=tags.slice(0,8).map(row=>'- '+escape(row.tag)+' · '+row.count+' 条 '+cite(rows.filter(m=>Core.tagsOf(String(m.content||'')).includes(row.tag)).map(m=>m.id)));
 const chars=texts.reduce((n,m)=>n+String(m.content).length,0);
 if(chars>LIMIT)return {kind:'topics',text:base+'\n\n文字量超过本次本机计算安全上限，未进行正文主题分析。'+(tagLines.length?'\n\n**现有标签**\n'+tagLines.join('\n'):'')+'\n\n缩小日期、标签或资料类型后可分析具体范围。',sources};
 // Topic map uses the same local clustering as the cognitive map, but here the
 // workspace includes documents and whole text rather than the note-only view.
 const valid=texts.filter(m=>Number.isFinite(Date.parse(m.created))),map=Topic.build(valid,Topic.MAX,null,{includeDocuments:true,fullText:true});
 const lines=map.groups.slice(0,8).map(group=>'- **'+escape(group.label)+'** · '+group.ids.length+' 条 '+cite(group.ids));
 const parts=[base];
 const scopeNote='本机读取 '+map.sampled+' / '+texts.length+' 条有文字记录'+(rows.length>texts.length?'；另有 '+(rows.length-texts.length)+' 条无文字记录':'')+'。';
 parts.push(scopeNote+(map.sampled<texts.length?' 部分未覆盖，以下主题只基于已读资料。':' 以下为内容聚类得到的主题线索，不是模型逐条语义总结。'));
 if(lines.length){parts.push('**主要主题**\n'+lines.join('\n')+(map.groups.length>8?'\n还有 '+(map.groups.length-8)+' 个较小主题。':''));}
 if(tagLines.length)parts.push('**常用标签**\n'+tagLines.join('\n')+(tags.length>8?'\n另有 '+(tags.length-8)+' 个标签。':''));
 if(!lines.length){const freq=new Map();for(const m of Topic.sample([...new Map(valid.sort((a,b)=>Date.parse(a.created)-Date.parse(b.created)||a.id.localeCompare(b.id)).map(m=>[m.id,m])).values()],Topic.MAX)){for(const t of Topic.terms(m.content,true).keys()){const v=freq.get(t)||[];v.push(m.id);freq.set(t,v);}}
 const themes=[...freq].filter(([,ids])=>ids.length>=2).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'zh-CN')).slice(0,6);if(themes.length)parts.push('**反复出现的词**\n'+themes.map(([t,ids])=>'- '+escape(t)+' · '+ids.length+' 条 '+cite(ids)).join('\n'));else parts.push('暂未发现稳定的重复主题。');}
 if(map.ungrouped.length)parts.push('另有 '+map.ungrouped.length+' 条记录尚未形成稳定主题。');
 // Use the same public scope, never send note excerpts to remote providers here.
 return {kind:'topics',text:parts.join('\n\n'),sources};
}
let activeJobs=0;
async function executeWorkspaceQuery(memos,route){
 if(route.kind!=='topics')return Context.localLibraryAnswer(memos,route);
 if(activeJobs>=3)throw Error('工作区主题正在计算，请稍后重试');
 const scope={kind:route.target||'all',tag:route.tag||'',start:route.start??null,end:route.end??null};
 const rows=Context.libraryScope(memos,scope).map(m=>({id:m.id,content:m.content,created:m.created,updated:m.updated,form:m.form,kind:m.kind,isDocument:m.isDocument,deleted:false}));
 activeJobs++;
 let worker,timeout;
 try{return await new Promise((resolve,reject)=>{worker=new Worker(__filename,{workerData:{rows,route:{...route,target:'all',tag:'',start:null,end:null}}});timeout=setTimeout(()=>reject(Error('工作区主题计算超时，请缩小范围重试')),30000);worker.once('message',v=>v?.ok?resolve(v.value):reject(Error(v?.message||'本机主题计算失败')));worker.once('error',reject);worker.once('exit',()=>reject(Error('本机主题计算已停止')));});}
 finally{clearTimeout(timeout);await worker?.terminate().catch(()=>{});activeJobs--;}
}
if(!isMainThread){try{parentPort.postMessage({ok:true,value:topicResult(workerData.rows,workerData.route)});}catch(e){parentPort.postMessage({ok:false,message:String(e.message||e)});}}
module.exports={topicResult,executeWorkspaceQuery};
