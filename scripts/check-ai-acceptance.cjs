'use strict';
// Does not infer UX quality from test count; prevents claiming a finished review while checklist rows are open.
const fs=require('node:fs'),path=require('node:path');
const text=fs.readFileSync(path.join(__dirname,'../docs/fomo-ai-acceptance.md'),'utf8');
const rows=text.split('\n').filter(line=>/^\| A\d{2} \|/.test(line)).map(line=>{const [id,task,status,evidence]=line.split('|').slice(1,5).map(v=>v.trim());return {id,task,status,evidence};});
const expected=Array.from({length:34},(_,i)=>'A'+String(i+1).padStart(2,'0'));
const missing=expected.filter(id=>rows.filter(r=>r.id===id).length!==1);
const proof=e=>{const shots=[...e.matchAll(/work\/[\w-]+\/[\w.-]+\.png/g)].map(m=>m[0]);return /版本[:：]\s*[a-f0-9]{7,40}/.test(e)&&/交互[:：]/.test(e)&&/回归[:：]/.test(e)&&/视觉结论[:：]/.test(e)&&shots.length>0&&shots.every(file=>fs.existsSync(path.join(__dirname,'..',file)));};
const open=rows.filter(r=>r.status!=='PASS'||!proof(r.evidence));
const rounds=/第一次完整实机巡检：PASS/.test(text)&&/第二次独立重走：PASS/.test(text);
console.log('AI UX acceptance:',rows.filter(r=>r.status==='PASS').length+'/'+expected.length,'rows; two full reviews:',rounds?'PASS':'OPEN');
for(const item of open)console.log(item.id,item.status,item.task);
if(missing.length||open.length||!rounds){console.error('NOT ACCEPTED: incomplete or failed UX evidence.',missing);process.exitCode=1;}else console.log('Checklist recorded as accepted; manual evidence must still be truthful.');
