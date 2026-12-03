'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process');
(async()=>{
 const root=path.resolve(__dirname,'..'),parent=path.join(root,'work');await fs.mkdir(parent,{recursive:true});const dir=await fs.mkdtemp(path.join(parent,'memo-id-'));
 const created='2026-12-02T06:30:52.000Z',memo={id:'old-a',content:'测试笔记',html:'<p>测试笔记</p>',images:[],created,updated:created};
 await fs.mkdir(path.join(dir,'data'));await fs.writeFile(path.join(dir,'data/state.json'),JSON.stringify({version:4,memos:[memo]}));
 await fs.writeFile(path.join(dir,'data/draft.json'),JSON.stringify({editing:'',current:{content:'未完成草稿 fomo://note/old-a',html:'<p>未完成草稿 <a href="fomo://note/old-a" data-memo-id="old-a">引用</a></p>',images:[],references:['old-a']},newDraft:{content:'',html:'',images:[]},inlineDrafts:{'old-a':{base:memo,draft:{content:'原位编辑草稿',html:'<p>原位编辑草稿</p>',images:[]}}},annotationDrafts:{'old-a':{content:'批注草稿',annotationOf:'old-a',references:['old-a'],images:[]}}}));
 await new Promise((resolve,reject)=>{const child=spawn(require('electron'),['--headless','--no-sandbox','--disable-gpu',root,'--self-test'],{env:{...process.env,MEMOFLOW_DATA_DIR:dir,MEMOFLOW_TEST_PHASE:'memo-id-migration'},stdio:'pipe',windowsHide:true});let output='';const timer=setTimeout(()=>{child.kill();reject(Error('ID 迁移实机测试超时'));},90000);child.stdout.on('data',chunk=>{output+=chunk;process.stdout.write(chunk);});child.stderr.on('data',chunk=>process.stderr.write(chunk));child.on('error',reject);child.on('exit',code=>{clearTimeout(timer);code===0&&output.includes('PASS: memo-id-migration')?resolve():reject(Error('ID 迁移实机测试失败，退出码 '+code));});});
})().catch(error=>{console.error(error);process.exitCode=1;});
