'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const composeURL=pathToFileURL(path.join(__dirname,'../dist/compose.html')).href;
const {dialog,ipcMain}=require('electron');
const {LocalFiles,distinguish}=require('./local-files.cjs');
const {fromMarkdown}=require('./writing-markdown.cjs');
const validateDocument=text=>fromMarkdown(text,{tables:true,local:{key:'validation',links:new Map(),blocks:[]}});
const filters=[{name:'Markdown',extensions:['md','markdown']}];
function createLocalWorkspace({profile,dataDir,canOpen,hosts,newHost}){
  let owner,opening,queue=Promise.resolve(),index;
  const library=()=>index??=new LocalFiles(profile,dataDir,validateDocument).init().catch(error=>{index=null;throw error;});
  const isOpen=()=>!!owner&&!owner.isDestroyed();
  async function open(id=null,recovery=false){
    if(!canOpen())throw Error('请等待当前操作完成');
    const files=await library();
    if(!opening)opening=(async()=>{
      if(isOpen())return owner;
      const available=hosts().filter(h=>h.longMode&&h.window&&!h.window.isDestroyed());
      const existing=available.find(h=>h.window.isFocused())||available.at(-1);
      return existing?.window||await newHost();
    })().finally(()=>{opening=null;});
    const win=await opening;
    if(!win||win.isDestroyed())throw Error('无法打开长文编辑器');
    if(win.isMinimized())win.restore();
    win.show();win.focus();
    if(recovery){
      if(!(await files.recovery()).some(r=>r.id===id))throw Error('草稿已更新，请刷新后再试');
      win.webContents.send('local:open-result',id);
    }else{
      const file=results.get(id);
      if(id&&(!file||!(files.isMounted(file)||files.book.recent.includes(file))))throw Error('访问权限已变化，请重新选择');
      win.webContents.send('local:open-result',id?files.entry(file).id:null);
    }
    return true;
  }
  // Main-window search receives display names and opaque ids only. Recheck the
  // current roots before handing a result to the local editor.
  let searchRevision=0;
  const results=new Map();
  async function search(query){
    const revision=++searchRevision;
    results.clear();
    const term=String(query||'').trim().slice(0,200);
    if(!term)return null;
    const index=await new LocalFiles(profile,dataDir).init();
    const cancelled=()=>revision!==searchRevision||!canOpen();
    const rows=[];
    for(const file of index.book.recent){
      const row=index.entry(file);
      if(!row.name.toLowerCase().includes(term.toLowerCase()))continue;
      results.set(row.id,file);
      rows.push({...row,location:path.basename(path.dirname(file))});
      if(rows.length===100)break;
    }
    let skipped=0,limited=false;
    for(const folder of index.book.roots){
      if(cancelled())return null;
      const root=index.entry(folder);
      let group;
      try{group=await index.list(root.id,term,cancelled);}
      catch{skipped++;continue;}
      if(!group||cancelled())return null;
      skipped+=group.skipped;
      limited||=!!group.limited;
      for(const row of group.rows){
        if(results.has(row.id))continue;
        if(rows.length===100){limited=true;break;}
        results.set(row.id,row.path);
        rows.push({...row,location:path.join(root.name,path.dirname(row.relative))});
      }
      if(rows.length>=100){limited=true;break;}
    }
    return {rows:distinguish(rows).map(({id,name,location,parent})=>({id,name,location:parent||location})),skipped,limited,roots:index.book.roots.length+index.book.recent.length};
  }
  async function openResult(id){
    const file=results.get(id);
    if(!file)throw Error('搜索结果已过期，请重新搜索');
    return open(id);
  }
  async function perform(win,files,op,p){
    async function pick(folder=false){
      const result=await dialog.showOpenDialog(win,{properties:[folder?'openDirectory':'openFile'],filters:folder?[]:filters});
      return !result.canceled&&result.filePaths[0];
    }
    async function destination(id,title,create=false){
      const name=create?'未命名.md':files.describe().name;
      const defaultPath=id?path.join(files.lookup(id),name):create?name:files.current.file||name;
      const res=await dialog.showSaveDialog(win,{title,defaultPath,filters,buttonLabel:'使用新文件名'});
      return !res.canceled&&res.filePath;
    }
    switch(op){
      case 'library':return files.library();
      case 'mount':{const folder=await pick(true);return folder?files.mount(folder):null;}
      case 'folder':return files.folder(p.id,p.name);
      case 'remove':return files.remove(p.id);
      case 'list':return files.list(p.id,p.query,()=>win.isDestroyed()||p.seq!==lastSearch.get(win));
      case 'new':{
        if(!p.create||!(await files.library()).untitled)return files.open(null);
        // An unnamed draft already exists. Choose a distinct path before starting another.
        const file=await destination(p.parent,'已有未命名草稿，请为新文稿选择位置',true);
        if(!file)return null;
        await files.target(file);
        const fs=require('node:fs/promises');
        await fs.writeFile(file,'',{flag:'wx',mode:0o600});
        return files.open(file);
      }
      case 'drop':{
        if(typeof p.file!=='string'||!path.isAbsolute(p.file)||!['.md','.markdown'].includes(path.extname(p.file).toLowerCase()))throw Error('请选择 .md 或 .markdown 文件');
        const result=await files.open(p.file);
        if(result.missing)throw Error('文件已移动');
        return result;
      }
      case 'open':{
        const file=p.id?files.lookup(p.id):await pick();
        if(!file)return null;
        const opened=await files.open(file);
        if(!opened.missing)return opened;
        if(!p.id)throw Error('文件已移动');
        const answer=await dialog.showMessageBox(win,{message:opened.name+' 已移动或删除',buttons:['取消','重新定位…'],defaultId:1,cancelId:0});
        if(answer.response!==1)return null;
        const replacement=await pick();
        return replacement?files.locate(p.id,replacement):null;
      }
      case 'link':{
        const linked=await files.relative(p.url,false);
        if(linked.missing)throw Error('链接目标已移动，请从最近打开中重新定位');
        return linked;
      }
      case 'image':return files.relative(p.url,true);
      case 'discard-changes':return files.discardChanges();
      case 'checkpoint':return files.checkpoint(p,p.leaving);
      case 'compare':return files.compare();
      case 'save':{
        const as=p.as||!files.current.file;
        const file=as?await destination(p.parent,'保存为新文件'):null;
        if(as&&!file)return null;
        return files.save(p.text,file);
      }
      case 'reload':{
        const answer=await dialog.showMessageBox(win,{type:'warning',message:'放弃当前修改和恢复草稿，读取磁盘版本？',buttons:['取消','重新读取'],cancelId:0,defaultId:0});
        return answer.response===1?files.open(files.current.file,{fresh:true}):null;
      }
      case 'move':{
        const file=await destination(null,'重命名或移动到同一磁盘');
        if(!file)return null;
        const answer=await dialog.showMessageBox(win,{type:'question',message:'移动原文件？',detail:file+'\n移动后相对链接可能失效。',buttons:['取消','移动'],cancelId:0,defaultId:0});
        return answer.response===1?files.relocate(file):null;
      }
      case 'reconnect':{const file=await pick();return file?files.reconnect(file):null;}
      case 'close':files.current=null;return;
      default:throw Error('不支持此操作');
    }
  }
  async function act(win,files,op,p){
    if(win.isDestroyed())throw Error('长文窗口已关闭');
    const browsing=['library','list','mount','folder','remove'].includes(op);
    if(!browsing&&isOpen()&&owner!==win){
      owner.focus();throw Error('请先在另一个长文窗口关闭本地文件');
    }
    if(!browsing&&!['open','new','drop'].includes(op)&&owner!==win)throw Error('请先打开文件');
    const value=await perform(win,files,op,p);
    if(op==='close')owner=null;else if(['open','new','drop'].includes(op)&&value)owner=win;
    return value;
  }
  const lastSearch=new WeakMap();
  async function dispatch(event,op,p={}){
    const win=hosts().find(h=>h.longMode&&h.window&&!h.window.isDestroyed()&&h.window.webContents===event.sender)?.window;
    if(!win||event.senderFrame!==event.sender.mainFrame||!['fomo://app/note.html',composeURL].includes(event.senderFrame.url.split('?')[0]))throw Error('拒绝外部访问');
    try{
      const files=await library();
      if(op==='list')lastSearch.set(win,p.seq);
      if(['list','image'].includes(op))return {value:await act(win,files,op,p)};
      const pending=queue.then(()=>act(win,files,op,p));
      queue=pending.catch(()=>{});
      return {value:await pending};
    }catch(error){
      return {error:({ENOENT:'找不到原文件或目录，请检查路径',EACCES:op==='open'?'无法访问目标文件，当前内容已保留':'没有访问权限，请另存副本',EPERM:'文件只读或被占用，请另存副本',EEXIST:'名称已存在，请换一个名称',EXDEV:'跨磁盘移动请使用另存为',ENOSPC:'磁盘空间不足'})[error.code]||error.message};
    }
  }
  ipcMain.handle('local:action',(event,op,p={})=>op==='drop'?{error:'请直接拖入本地文件'}:dispatch(event,op,p));
  ipcMain.handle('local:drop',(event,file)=>dispatch(event,'drop',{file}));
  async function discardRecovery(id,token){
    if(!canOpen())throw Error('请等待当前操作完成');
    const pending=queue.then(async()=>{const files=await library();return files.discardRecovery(id,token,{active:isOpen()});});
    queue=pending.catch(()=>{});
    return pending;
  }
  return {open,isOpen,search,openResult,recovery:async()=> (await library()).recovery(),resume:id=>open(id,true),discardRecovery};
}
module.exports={createLocalWorkspace};
