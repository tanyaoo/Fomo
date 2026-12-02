'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process');
(async()=>{
 const root=path.resolve(__dirname,'..');
 await fs.mkdir(path.join(root,'work'),{recursive:true});
 const directory=await fs.mkdtemp(path.join(root,'work','multi-inline-'));
 for(const [phase,pass] of [['inline-edit-first','multi-inline-edit'],['inline-edit-restart','multi-inline-restart']])await new Promise((resolve,reject)=>{
  const child=spawn(require('electron'),['--headless','--no-sandbox','--disable-gpu',root,'--self-test'],{env:{...process.env,MEMOFLOW_DATA_DIR:directory,MEMOFLOW_TEST_PHASE:phase,MEMOFLOW_TEST_MULTI_INLINE:'1'},stdio:'pipe',windowsHide:true});
  let output='';const timer=setTimeout(()=>{child.kill();reject(Error('多卡片原位编辑测试超时'));},90000);
  child.stdout.on('data',data=>{output+=data;process.stdout.write(data);});child.stderr.on('data',data=>process.stderr.write(data));
  child.on('error',reject);child.on('exit',code=>{clearTimeout(timer);code===0&&output.includes('PASS: '+pass)?resolve():reject(Error('多卡片原位编辑测试失败 '+phase+'，退出码 '+code));});
 });
})().catch(error=>{console.error(error);process.exitCode=1;});
