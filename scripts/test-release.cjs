'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),directory=path.join(root,'work/release-checks');fs.mkdirSync(directory,{recursive:true});
const profiles=fs.mkdtempSync(path.join(directory,'profiles-'));
function isolatedEnvironment(check){
 return {...process.env,FOMO_ISOLATED_TEST:'1',MEMOFLOW_DATA_DIR:fs.mkdtempSync(path.join(profiles,check.replaceAll(':','-')+'-'))};
}
const checks=['test','test:compose','test:compose-windows','test:compose-editor','test:desktop','test:lifecycle','test:workspace','test:annotation-drafts','test:reference-navigation','test:editor','test:updates','test:refinements','test:list-menu','test:cards','test:tags-cards','test:sidebar','test:tag-management','test:inline-edit','test:dialogs','test:settings','test:agent-chat','test:exports','test:discovery','test:feedback','test:share-images','test:detail-relations','test:writing-tables','test:writing-continuity','test:writing-structures','test:writing-navigation','test:visual-system','test:writing-library','test:writing-material-flow','test:writing-forms','test:local-writing','test:writing-refinement','test:writing-markdown','test:writing-links','test:writing-shortcuts','test:writing-lifecycle','test:writing-parity','test:long-paste','test:note-recovery','test:manual-writing','test:note-window','test:note-scrollbar','test:motion-lightbox','test:typora-autosave','test:icons','test:ux-polish','test:ui-detail-upgrade','test:writing-images','test:accent-theme','test:tonal-surfaces','test:writing-palette','test:author-highlight','test:writing-inline-tools','test:writing-ai','test:writing-review-rail','test:writing-notion-frames'];
const results=[];
for(const check of checks){
 const file=path.join(directory,check.replaceAll(':','-')+'.log');let result,passed=false;
 for(let attempt=1;attempt<=2&&!passed;attempt++){
  const fd=fs.openSync(file,attempt===1?'w':'a');result=spawnSync(process.execPath,[process.env.npm_execpath,'run',check],{cwd:root,env:{...isolatedEnvironment(check),MEMOFLOW_SKIP_ID_MIGRATION:'1'},stdio:['ignore',fd,fd],windowsHide:true,timeout:180000});fs.closeSync(fd);
  passed=!result.error&&result.status===0;
  if(!passed&&attempt===1)console.log(`RETRY: ${check}（首次 Electron 测试未通过，隔离重试）`);
 }
 results.push({check,passed});console.log(`${passed?'PASS':'FAIL'}: ${check}`);
 if(!passed){if(result.error)console.error(result.error.message);console.error(fs.readFileSync(file,'utf8').split(/\r?\n/).slice(-45).join('\n'));}
 fs.writeFileSync(path.join(directory,'results.json'),JSON.stringify(results,null,2));
}
const metadata=spawnSync(process.execPath,[path.join(root,'scripts/test-note-metadata.cjs')],{cwd:root,stdio:'inherit',windowsHide:true});
const migrationEnv=isolatedEnvironment('memo-id-migration');delete migrationEnv.MEMOFLOW_SKIP_ID_MIGRATION;
const migration=spawnSync(process.execPath,[path.join(root,'scripts/test-memo-id-migration.cjs')],{cwd:root,env:migrationEnv,stdio:'inherit',windowsHide:true,timeout:120000});
const failed=results.filter(result=>!result.passed).map(result=>result.check);if(metadata.status!==0)failed.push('note-metadata');if(migration.status!==0)failed.push('memo-id-migration');
if(failed.length){console.error('Release checks failed: '+failed.join(', '));process.exitCode=1;}else console.log('PASS: all release checks');
