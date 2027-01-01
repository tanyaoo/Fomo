'use strict';
const path=require('node:path'),{createHash}=require('node:crypto');
const FILE='ai-tasks.json',MAX_BYTES=32*1024*1024,states=new Set(['running','complete','no_sources','failed','cancelled','interrupted']);
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,80}$/.test(id);
const str=(value,max)=>typeof value==='string'&&value.length<=max;
const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const number=value=>Number.isSafeInteger(value)&&value>=0;
function validate(value){
 if(!value||value.version!==1||!Array.isArray(value.tasks)||value.tasks.length>20||!Array.isArray(value.runs)||value.runs.length>100||Buffer.byteLength(JSON.stringify(value))>MAX_BYTES)throw Error('AI 定时档案格式或大小无效，原文件保留');
 const tasks=new Set(),runs=new Set();
 for(const t of value.tasks){if(!t||!validId(t.id)||tasks.has(t.id)||!str(t.name,60)||!t.name.trim()||!str(t.prompt,4000)||!t.prompt.trim()||!str(t.description,200)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)||!Array.isArray(t.days)||!t.days.length||t.days.length>7||t.days.some(n=>!number(n)||n>6)||!['skill','recent7','recent30'].includes(t.scope)||typeof t.enabled!=='boolean'||!str(t.binding,64)||t.binding&&!/^[a-f0-9]{64}$/.test(t.binding)||!number(t.enabledAt))throw Error('AI 定时任务配置无效，原文件保留');tasks.add(t.id);}
 for(const r of value.runs){if(!r||!validId(r.id)||runs.has(r.id)||!validId(r.taskId)||!str(r.name,60)||!/^\d{4}-\d{2}-\d{2}$/.test(r.day)||!date(r.started)||!states.has(r.status)||!str(r.content,60000)||!str(r.model,300)||!Array.isArray(r.sources)||r.sources.length>10||r.finished!==undefined&&!date(r.finished)||r.readAt!==undefined&&!date(r.readAt)||r.error!==undefined&&!str(r.error,300))throw Error('AI 定时执行记录无效，原文件保留');runs.add(r.id);if(r.status==='complete'&&(!r.sources.length||!r.content.trim()))throw Error('已完成定时报告缺少真实证据或正文，原文件保留');
 const sourceIds=new Set();for(const s of r.sources){if(!s||!str(s.id,200)||!s.id||sourceIds.has(s.id)||!date(s.created)||!date(s.updated)||s.kind!=='note'||!str(s.text,5000)||!s.text||typeof s.truncated!=='boolean'||!str(s.reason,200))throw Error('AI 定时证据记录无效，原文件保留');sourceIds.add(s.id);}
 if(r.coverage!==undefined){const c=r.coverage;if(!c||!['skill','recent7','recent30'].includes(c.scope)||!(c.scope==='skill'?c.matched===null:number(c.matched)&&c.matched>=r.sources.length)||c.analyzed!==r.sources.length||c.full!==r.sources.filter(s=>!s.truncated).length||c.truncated!==r.sources.filter(s=>s.truncated).length||c.chars!==r.sources.reduce((sum,s)=>sum+s.text.length,0)||!date(c.asOf))throw Error('AI 定时分析范围无效，原文件保留');}
 }
 return value;
}
async function raw(store){const file=path.join(store.directory,FILE);let stat;try{stat=await store.io.lstat(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}if(!stat.isFile()||stat.isSymbolicLink()||stat.size>MAX_BYTES)throw Error('AI 定时档案文件类型或大小无效，原文件保留');return validate(await store.readJSON(file));}
async function status(store){try{const archive=await raw(store);return {archive,fingerprint:hash(archive),damaged:false};}catch(error){const file=path.join(store.directory,FILE),stat=await store.io.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>MAX_BYTES*2)throw error;const bytes=await store.io.readFile(file);if(bytes.length>MAX_BYTES*2)throw error;return {archive:null,fingerprint:'damaged:'+createHash('sha256').update(bytes).digest('hex'),damaged:true,bytes};}}
function disableForRestore(archive){const now=new Date().toISOString();return validate({...archive,tasks:archive.tasks.map(t=>({...t,enabled:false,binding:'',enabledAt:0})),runs:archive.runs.map(r=>r.status==='running'?{...r,status:'interrupted',finished:now}:r)});}
module.exports={FILE,MAX_BYTES,validate,raw,status,hash,disableForRestore};
