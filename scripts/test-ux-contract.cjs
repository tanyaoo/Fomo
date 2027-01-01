'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {contracts}=require('./ux-contracts.cjs'),root=path.resolve(__dirname,'..'),pkg=require('../package.json');
const args=process.argv.slice(2),at=args.indexOf('--group'),requested=at<0?null:new Set(String(args[at+1]||'').split(',').map(x=>x.trim()).filter(Boolean));
const groups=requested?contracts.filter(g=>requested.has(g.id)):contracts;
if(requested&&(!requested.size||groups.length!==requested.size))throw Error('Unknown UX contract; use --plan for IDs.');
if(args.includes('--plan')){for(const g of groups)console.log(g.id+' '+g.label+' | automated: '+[...g.checks,...g.extra].join(', ')+' | actual evidence: '+g.observe.join(' / '));process.exit(0);}
function scriptFor(check){const code=pkg.scripts[check];if(!code||!/^node scripts\/[\w-]+\.cjs$/.test(code))throw Error('Invalid contract check '+check);return code.slice(5);}
const jobs=new Map();for(const g of groups){for(const check of g.checks)jobs.set(scriptFor(check),check);for(const check of g.extra){const file='scripts/'+check+'.cjs';if(!jobs.has(file))jobs.set(file,check);}}
fs.mkdirSync(path.join(root,'work'),{recursive:true});const dir=fs.mkdtempSync(path.join(root,'work/ux-contract-')),results=[];const commit=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',windowsHide:true}).stdout?.trim();
fs.writeFileSync(path.join(dir,'run.json'),JSON.stringify({commit,started:new Date().toISOString(),groups:groups.map(g=>g.id),jobs:[...jobs.keys()]},null,2));
for(const [script,check] of jobs){if(!fs.existsSync(path.join(root,script)))throw Error('Missing test '+script);const file=path.join(dir,check.replaceAll(':','-')+'.log'),profile=fs.mkdtempSync(path.join(dir,'profile-')),fd=fs.openSync(file,'w'),started=Date.now();let child;try{child=spawnSync(process.execPath,[path.join(root,script)],{cwd:root,env:{...process.env,FOMO_ISOLATED_TEST:'1',MEMOFLOW_SKIP_ID_MIGRATION:'1',MEMOFLOW_ALLOW_MULTI_INSTANCE:'1',MEMOFLOW_DATA_DIR:profile},stdio:['ignore',fd,fd],windowsHide:true,timeout:check==='test:ai-regression'?480000:180000});}finally{fs.closeSync(fd);}
 const result={check,script,passed:!child.error&&child.status===0,seconds:Math.round((Date.now()-started)/100)/10,log:file};results.push(result);console.log((result.passed?'PASS ':'FAIL ')+check+' '+result.seconds+'s');if(!result.passed)console.error(fs.readFileSync(file,'utf8').split(/\r?\n/).slice(-12).join('\n'));fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(results,null,2));
}
const outcomes=groups.map(g=>{const names=[...g.checks.map(scriptFor),...g.extra.map(x=>'scripts/'+x+'.cjs')],failed=names.filter(name=>!results.some(r=>r.script===name&&r.passed));return{id:g.id,label:g.label,automatedChecksPassed:failed.length===0,failed,remainingActualEvidence:g.observe};});
fs.writeFileSync(path.join(dir,'contracts.json'),JSON.stringify(outcomes,null,2));console.log('UX contract automated evidence (not full UX acceptance): '+dir);if(results.some(r=>!r.passed))process.exitCode=1;
