'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {BrowserWindow,dialog,ipcMain}=require('electron');
const {installEditContextMenu}=require('./edit-context-menu.cjs');
const {LocalFiles}=require('./local-files.cjs');
const {renderLocal}=require('./writing-markdown.cjs');
const view=path.join(__dirname,'../dist/local.html');
const filters=[{name:'Markdown',extensions:['md','markdown']}];
function createLocalWindow({profile,dataDir,theme,canOpen,showMain}){
  let win,files,opening,afterClose,queue=Promise.resolve(),closing=false;
  const isOpen=()=>!!opening||!!win&&!win.isDestroyed();
  async function open(){
    if(!canOpen())throw Error('请等待当前操作完成');
    if(opening)return opening;
    if(isOpen()){if(win.isMinimized())win.restore();win.show();win.focus();return true;}
    opening=(async()=>{
      files=await new LocalFiles(profile,dataDir).init();
      if(!canOpen())throw Error('请稍后再试');
      const w=win=new BrowserWindow({width:1120,height:800,minWidth:480,minHeight:420,show:false,
        title:'本地写作 · Fomo',icon:path.join(__dirname,'assets/icon.ico'),
        webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'local-preload.cjs')}});
      w.setMenu(null);
      installEditContextMenu(w);
      w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      for(const name of ['will-navigate','will-attach-webview'])w.webContents.on(name,e=>e.preventDefault());
      w.webContents.on('before-input-event',(event,input)=>{
        if(input.key==='F5'||(input.control||input.meta)&&input.key.toLowerCase()==='r')event.preventDefault();
      });
      w.on('close',e=>{
        if(closing||w.webContents.isCrashed())return;
        e.preventDefault();w.webContents.send('local:close');
      });
      w.once('closed',()=>{
        const resume=afterClose;win=null;closing=false;afterClose=null;
        if(resume)setImmediate(resume);
      });
      try{await w.loadFile(view);w.show();return true;}
      catch(error){if(!w.isDestroyed())w.destroy();throw error;}
    })();
    try{return await opening;}finally{opening=null;}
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
        rows.push({id:row.id,name:row.name,location:path.join(root.name,row.relative)});
      }
      if(rows.length>=100){limited=true;break;}
    }
    return {rows,skipped,limited,roots:index.book.roots.length};
  }
  async function openResult(id){
    const file=results.get(id);
    if(!file)throw Error('搜索结果已过期，请重新搜索');
    await open();
    if(closing||!win||!files.isMounted(file))throw Error('请重新添加文件夹后再打开');
    if(files.current?.file!==file)win.webContents.send('local:open-result',files.entry(file).id);
  }
  function requestClose(done){
    if(opening){opening.then(()=>requestClose(done),done);return;}
    if(!isOpen()){done();return;}
    afterClose=done;win.close();
  }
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
  async function act(op,p){
    switch(op){
      case 'init':return {theme:await theme(),library:await files.library()};
      case 'library':return files.library();
      case 'main':return showMain();
      case 'fullscreen':win.setFullScreen(!win.isFullScreen());return;
      case 'mount':{const folder=await pick(true);return folder?files.mount(folder):null;}
      case 'folder':return files.folder(p.id,p.name);
      case 'remove':return files.remove(p.id);
      case 'list':return files.list(p.id,p.query,()=>win?.isDestroyed()||!win||p.seq!==lastSearch);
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
      case 'preview':return renderLocal(p.text);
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
      case 'quit':closing=true;setImmediate(()=>win?.close());return;
      case 'cancelQuit':afterClose=null;return;
      default:throw Error('不支持此操作');
    }
  }
  let lastSearch=0;
  ipcMain.handle('local:action',async(event,op,p={})=>{
    if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||
      event.senderFrame.url!==pathToFileURL(view).href)throw Error('拒绝外部访问');
    try{
      if(op==='list')lastSearch=p.seq;
      if(['list','preview','image'].includes(op))return {value:await act(op,p)};
      const pending=queue.then(()=>act(op,p));
      queue=pending.catch(()=>{});
      return {value:await pending};
    }catch(error){
      return {error:({ENOENT:'找不到原文件或目录，请检查路径',EACCES:'没有访问权限，请另存副本',EPERM:'文件只读或被占用，请另存副本',EEXIST:'名称已存在，请换一个名称',EXDEV:'跨磁盘移动请使用另存为',ENOSPC:'磁盘空间不足'})[error.code]||error.message};
    }
  });
  return {open,isOpen,requestClose,search,openResult};
}
module.exports={createLocalWindow};
