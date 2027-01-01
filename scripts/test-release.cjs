'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {releaseContractReport}=require('./ux-contracts.cjs');
const root=path.resolve(__dirname,'..'),directory=path.join(root,'work/release-checks');fs.mkdirSync(directory,{recursive:true});
const profiles=fs.mkdtempSync(path.join(directory,'profiles-'));
function isolatedEnvironment(check){
 return {...process.env,FOMO_ISOLATED_TEST:'1',MEMOFLOW_DATA_DIR:fs.mkdtempSync(path.join(profiles,check.replaceAll(':','-')+'-'))};
}
const checks=['test','test:compose','test:compose-windows','test:ipc-window-boundary','test:diagnostics','test:renderer-recovery','test:global-shortcuts','test:window-geometry','test:high-dpi','test:compose-editor','test:desktop','test:lifecycle','test:workspace','test:annotation-drafts','test:reference-navigation','test:editor','test:updates','test:refinements','test:list-menu','test:cards','test:tags-cards','test:sidebar','test:tag-management','test:inline-edit','test:dialogs','test:settings','test:agent-chat','test:ai-providers','test:chatgpt-auth','test:ai-regression','test:exports','test:discovery','test:discovery-ai','test:feedback','test:share-images','test:detail-relations','test:writing-tables','test:writing-continuity','test:writing-structures','test:writing-navigation','test:visual-system','test:writing-library','test:writing-material-flow','test:writing-forms','test:local-writing','test:writing-refinement','test:writing-markdown','test:writing-links','test:writing-shortcuts','test:writing-lifecycle','test:writing-parity','test:long-paste','test:note-recovery','test:manual-writing','test:note-window','test:note-scrollbar','test:motion-lightbox','test:typora-autosave','test:icons','test:ux-polish','test:ux-latency','test:ui-detail-upgrade','test:writing-images','test:accent-theme','test:tonal-surfaces','test:writing-palette','test:author-highlight','test:writing-inline-tools','test:writing-ai','test:writing-review-rail','test:writing-notion-frames'];
const results=[];
for(const check of checks){
 const file=path.join(directory,check.replaceAll(':','-')+'.log');let result,passed=false;const attempts=[];
 for(let attempt=1;attempt<=2&&!passed;attempt++){
  const start=Date.now(),fd=fs.openSync(file,attempt===1?'w':'a');fs.writeSync(fd,'\n=== Attempt '+attempt+' ===\n');result=spawnSync(process.execPath,[process.env.npm_execpath,'run',check],{cwd:root,env:{...isolatedEnvironment(check),MEMOFLOW_SKIP_ID_MIGRATION:'1'},stdio:['ignore',fd,fd],windowsHide:true,timeout:check==='test:ai-regression'?480000:180000});fs.closeSync(fd);
  passed=!result.error&&result.status===0;
  attempts.push({attempt,passed,exitCode:result.status,signal:result.signal||null,spawnError:result.error?.code||null,durationMs:Date.now()-start});
  if(!passed&&attempt===1)console.log(`RETRY: ${check}（首次 Electron 测试未通过，隔离重试）`);
 }
 results.push({check,passed,attempts,log:path.basename(file)});console.log(`${passed?'PASS':'FAIL'}: ${check}`);
 if(!passed){if(result.error)console.error(result.error.message);console.error(fs.readFileSync(file,'utf8').split(/\r?\n/).slice(-45).join('\n'));}
 fs.writeFileSync(path.join(directory,'results.json'),JSON.stringify(results,null,2));
}
const metadata=spawnSync(process.execPath,[path.join(root,'scripts/test-note-metadata.cjs')],{cwd:root,stdio:'inherit',windowsHide:true});
const migrationEnv=isolatedEnvironment('memo-id-migration');delete migrationEnv.MEMOFLOW_SKIP_ID_MIGRATION;
const migration=spawnSync(process.execPath,[path.join(root,'scripts/test-memo-id-migration.cjs')],{cwd:root,env:migrationEnv,stdio:'inherit',windowsHide:true,timeout:120000});
const ux=releaseContractReport(results);fs.writeFileSync(path.join(directory,'ux-contracts.json'),JSON.stringify(ux,null,2));const missingUX=ux.filter(g=>!g.automated).map(g=>g.id);console.log('UX mapped release check evidence: '+ux.filter(g=>g.automated).length+'/'+ux.length+' (actual visual/interaction evidence still required)');
const failed=results.filter(result=>!result.passed).map(result=>result.check);if(missingUX.length)failed.push(...missingUX.map(id=>'UX-contract-'+id));if(metadata.status!==0)failed.push('note-metadata');if(migration.status!==0)failed.push('memo-id-migration');
if(failed.length){console.error('Release checks failed: '+failed.join(', '));process.exitCode=1;}else console.log('PASS: all release checks');
const retried=results.filter(r=>r.attempts.length>1);if(retried.length)console.log('Initial failures preserved in results.json and separate attempt sections: '+retried.map(r=>r.check).join(', '));
