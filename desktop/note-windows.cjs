'use strict';
const path=require('node:path');
const {BrowserWindow,ipcMain,dialog,screen}=require('electron');
const {fitWindowBounds,bindWindowWorkArea}=require('./window-geometry.cjs');
const {installExternalLinks}=require('./external-links.cjs');
const Core=require('../dist/core.js');
const {FloatTray}=require('./float-tray.cjs');
const {installEditContextMenu}=require('./edit-context-menu.cjs');
const {trustedWindowFrame,NOTE_VIEW:VIEW}=require('./ipc-boundary.cjs');
class NoteWindows {
  constructor({root,getStore,onEdit,onCompose,onSaved,getComposeBounds,onOpenWritingDraft}){
    this.root=root;this.getStore=getStore;this.onEdit=onEdit;this.onCompose=onCompose;this.getComposeBounds=getComposeBounds;this.onSaved=onSaved;this.windows=new Map();this.floatTray=new FloatTray({root,getStore,onOpen:id=>this.open(id,false)});
    const authorize=event=>{const entry=this.windows.get(event?.sender?.id);if(!entry||!trustedWindowFrame(event,entry.window,VIEW))throw Error('拒绝非笔记窗口请求');return entry;};
    ipcMain.handle('note-window:agent-library-plan',async(event,question,priorIds,expansion=[])=>{const entry=authorize(event);if(typeof question!=='string'||!question.trim()||question.length>2000)throw Error('本机查询无效');const context=require('../dist/ai-context.js'),state=await this.getStore().readState();return context.writingLibraryPlan(state.memos,question,{priorIds,expansion:expansion.length?require('./ai-context-expansion.cjs').normalizeExpansion(JSON.stringify(expansion)):[],exclude:[entry.id]});});
    ipcMain.handle('note-window:workspace-action',async(event,call,anchors=[])=>{const entry=authorize(event);const state=await this.getStore().readState();return require('./workspace-agent.cjs').runWorkspaceCall(state.memos,call,{writing:true,anchors:Array.isArray(anchors)?anchors:[],exclude:[entry.id]});});
    ipcMain.handle('note-window:agent-local-query',async(event,question,priorSearch,anchorIds=[])=>{authorize(event);if(typeof question!=='string'||!question.trim()||question.length>2000)throw Error('本机查询无效');const context=require('../dist/ai-context.js'),route=context.routeConversation(question,priorSearch?{local:true,localSearch:context.cleanLocalSearch(priorSearch)}:{},Array.isArray(anchorIds)?anchorIds:[]);if(!['stats','search','overview','tags','related','topics'].includes(route.kind))throw Error('该问题需要对话分析');const state=await this.getStore().readState();return require('./workspace-query.cjs').executeWorkspaceQuery(state.memos,route);});
    ipcMain.handle('note-window:writing-library',async(event,filter,query,limit)=>{
      const entry=authorize(event),result=await require('./writing-library.cjs').listWriting(this.getStore(),filter,query,limit);
      return {...result,current:{kind:'note',id:entry.id}};
    });
    ipcMain.handle('note-window:open-writing',async(event,kind,id,newWindow=false)=>{
      const entry=authorize(event);
      if(kind==='compose')return onOpenWritingDraft(id,entry.window.getBounds());
      const state=await this.getStore().readState();
      if(kind!=='note'||!state.memos.some(note=>note.id===id&&!note.deleted))throw Error('文稿已不存在');
      if(newWindow||[...this.windows.values()].some(other=>other!==entry&&other.id===id))return this.open(id,false);
      if(entry.saving)throw Error('请等待当前保存完成');
      entry.id=id;entry.promotion=null;entry.lastDraft=null;entry.dirty=false;
      entry.window.webContents.send('note-window:switch');return true;
    });
    ipcMain.handle('note-window:window-action',(event,action)=>require('./writing-window-controls.cjs').windowAction(authorize(event).window,action));
    ipcMain.handle('note-window:copy-text',(event,value)=>{authorize(event);return require('./writing-files.cjs').copyText(value);});
    ipcMain.handle('note-window:write-clipboard',(event,payload)=>{authorize(event);return require('./writing-files.cjs').writeClipboard(payload);});
    ipcMain.handle('note-window:read-clipboard-text',event=>{authorize(event);return require('./writing-files.cjs').readClipboardText();});
    ipcMain.handle('note-window:edit-clipboard',(event,action)=>{const entry=authorize(event);if(!['cut','copy','paste'].includes(action))throw Error('不支持的编辑操作');entry.window.webContents[action]();return true;});
    ipcMain.handle('note-window:export-markdown',(event,payload)=>{const entry=authorize(event);return require('./writing-files.cjs').exportMarkdown(entry.window,payload);});
    ipcMain.handle('note-window:edit-state',(event,value)=>{const entry=authorize(event);entry.dirty=value?.dirty===true;entry.saving=value?.saving===true;return true;});
    ipcMain.handle('note-window:write-draft',async(event,value)=>{const entry=authorize(event);entry.lastDraft=await this.getStore().writeNoteDraft(entry.id,value);return entry.lastDraft;});
    ipcMain.handle('note-window:discard-draft',async(event,value)=>{const entry=authorize(event);const cleared=await this.getStore().clearNoteDraftIfMatches(entry.id,value);if(cleared)entry.lastDraft=null;return cleared;});
    ipcMain.handle('note-window:read',async event=>{const entry=authorize(event),floating=entry.window.isAlwaysOnTop();const state=await this.getStore().readState();const memo=state.memos.find(m=>m.id===entry.id);const links=Core.relationships(state.memos,entry.id),summarize=m=>({id:m.id,content:m.content,deleted:!!m.deleted,missing:!!m.missing,...(m.sourceSlug?{sourceSlug:m.sourceSlug}:{})});let draft=null,draftError='';try{draft=await this.getStore().readNoteDraft(entry.id);}catch(error){draftError=error.message;}entry.lastDraft=draft;const expand=!!entry.expand;entry.expand=false;return {expand,memo:memo||null,draft,draftError,links:Object.fromEntries(Object.entries(links).map(([key,rows])=>[key,rows.map(summarize)])),theme:state.theme,display:Core.displayPreferences(state.display),floating};});
    ipcMain.handle('note-window:save',async(event,payload)=>{
      const entry=authorize(event);if(!payload||typeof payload.content!=='string'||typeof payload.html!=='string')throw Error('笔记内容无效');
      if(payload.content.length>Core.NOTE_LIMITS.text||payload.html.length>Core.NOTE_LIMITS.html)throw Error('笔记内容过长');
      const state=await this.getStore().readState(),asCopy=payload.asCopy===true;
      if(asCopy&&payload.base?.id!==entry.id)throw Error('副本文稿来源无效');
      const target=asCopy?Core.validate({memos:[payload.base]}).memos[0]:state.memos.find(m=>m.id===entry.id);
      if(!target||target.deleted)throw Error('原笔记已移除或已放入回收站');
      if(!asCopy&&payload.base&&JSON.stringify(Core.validate({memos:[payload.base]}).memos[0])!==JSON.stringify(target))throw Error('原笔记已在其他窗口修改，请保留当前内容后重新打开');
      if(payload.images!==undefined){
        if(!Array.isArray(payload.images)||payload.images.some(src=>typeof src!=='string'||!/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)))throw Error('图片格式无效');
        const original=new Set(target.images||[]),added=payload.images.filter(src=>!original.has(src)),sizes=added.map(src=>Buffer.from(src.slice(src.indexOf(',')+1),'base64').length);
        if(sizes.some(size=>size>8*1024*1024)||sizes.reduce((n,size)=>n+size,0)>32*1024*1024)throw Error('新增图片超出大小限制');
      }
      const desired=JSON.parse(JSON.stringify(state));
      const memo=asCopy?{...target,id:require('./memo-id.cjs').createMemoId(),created:new Date().toISOString(),updated:new Date().toISOString(),deleted:false}:desired.memos.find(m=>m.id===entry.id);
      if(payload.promote===true||asCopy)memo.form='document';
      if(asCopy)desired.memos.unshift(memo);
      if(payload.images!==undefined)memo.images=[...payload.images];
      const oldInline=new Set([...Core.memoIds(target.content),...Core.memoIds(target.html)]);
      memo.references=payload.references??(target.references||[]).filter(id=>!oldInline.has(id));
      if(payload.materialIds!==undefined){const ids=Core.materialIds(payload.materialIds,memo.id);if(ids.length)memo.materialIds=ids;else delete memo.materialIds;}
      memo.content=payload.content;memo.html=payload.html;memo.updated=new Date().toISOString();memo.references=Core.refsOf(memo);
      const saved=await this.getStore().save(state,desired);
      if(!asCopy)entry.promotion=payload.promote===true&&!Core.isDocument(target)?saved.memos.find(m=>m.id===entry.id):null;
      let draftCleared=true;try{if(!asCopy)draftCleared=await this.getStore().clearNoteDraftIfMatches(entry.id,payload.draft);}catch{draftCleared=false;}if(draftCleared&&!asCopy)entry.lastDraft=null;this.notify();this.floatTray?.notify();this.onSaved?.(memo.id);return {draftCleared,memo:saved.memos.find(m=>m.id===memo.id)};
    });
    ipcMain.handle('note-window:undo-promotion',async event=>{
      const entry=authorize(event),store=this.getStore(),promotion=entry.promotion;
      const state=await store.readState(),memo=state.memos.find(m=>m.id===entry.id);
      if(!promotion||!memo||memo.deleted||!Core.isDocument(memo)||JSON.stringify(memo)!==JSON.stringify(promotion)){
        return null;
      }
      // Only restore the classification. Never replay the pre-expansion body.
      const desired={...state,memos:state.memos.map(m=>m===memo?{...m,form:'note'}:m)};
      const saved=await store.saveIfUnchanged(state,desired);
      entry.promotion=null;
      this.notify();this.floatTray?.notify();this.onSaved?.(memo.id);
      return saved.memos.find(m=>m.id===memo.id);
    });
    ipcMain.handle('note-window:open',async(event,id)=>{const entry=authorize(event),state=await this.getStore().readState(),links=Core.relationships(state.memos,entry.id),target=Core.resolveRef(state.memos,id);if(!target||!Object.values(links).flat().some(m=>m.id===target.id&&!m.missing))throw Error('无效的引用');return this.open(target.id,false);});
    ipcMain.handle('note-window:float',(event,value)=>{const entry=authorize(event);if(typeof value!=='boolean')throw Error('浮窗状态无效');const actual=require('./writing-window-controls.cjs').setWindowPinned(entry.window,value);entry.window.setSkipTaskbar(actual);return actual;});
    ipcMain.handle('note-window:new-document',(event,payload)=>this.onCompose(authorize(event).window.getBounds(),payload??{}));
    ipcMain.handle('note-window:compose',async event=>{const entry=authorize(event);return await this.onCompose?.(entry.window.getBounds());});
    ipcMain.handle('note-window:writing-mode',(event,value)=>{const entry=authorize(event);if(typeof value!=='boolean')throw Error('写作模式无效');const win=entry.window;if(value===!!entry.longMode)return value;if(win.isMaximized()||win.isFullScreen()){entry.longMode=value;return value;}if(value){entry.shortBounds=win.getBounds();win.setBounds(require('./writing-window-controls.cjs').longWritingBounds(win,screen));}else if(entry.shortBounds){win.setBounds(this.safeBounds(entry.shortBounds));entry.shortBounds=null;}entry.longMode=value;return value;});
    ipcMain.handle('note-window:close',event=>{const entry=authorize(event);entry.closeReady=true;entry.window.close();});
    ipcMain.handle('note-window:edit',async event=>{const entry=authorize(event),state=await this.getStore().readState();if(!state.memos.some(m=>m.id===entry.id&&!m.deleted))throw Error('原笔记已移除');if(entry.window.isDestroyed())return;entry.window.setAlwaysOnTop(false);this.onEdit(entry.id);});
  }
  safeBounds(bounds){
    if(!bounds||!['x','y','width','height'].every(key=>Number.isFinite(bounds[key])))return null;
    return fitWindowBounds(bounds,screen,{width:544,height:774,minWidth:360,minHeight:420}).bounds;
  }
  async open(id,floating=false,bounds=null,onShown=null,expand=null){
    if(typeof id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(id)||typeof floating!=='boolean')throw Error('笔记窗口参数无效');
    const state=await this.getStore().readState(),memo=Core.resolveRef(state.memos,id);if(!memo)throw Error('找不到这条笔记');id=memo.id;
    if(floating)return this.floatTray.add(id);
    const requested=bounds?this.safeBounds(bounds):null;
    const composeBounds=!requested&&this.getComposeBounds?await this.getComposeBounds():null;
    const existing=[...this.windows.values()].find(e=>e.id===id);if(existing){
      if(expand?.draft)throw Error('请先关闭这条笔记的独立窗口，原位修改已保留');
      if(expand)existing.expand=true;
      if(requested)existing.window.setBounds(requested);existing.window.setAlwaysOnTop(floating);existing.window.webContents.send('note-window:changed');existing.window.show();existing.window.focus();onShown?.(existing.window);return true;}
    if(expand?.draft){
      const {base,content,html,images,selection,references,materialIds}=expand.draft;
      if(memo.deleted||JSON.stringify(Core.validate({memos:[base]}).memos[0])!==JSON.stringify(memo))throw Error('原笔记已变更，当前编辑已保留');
      await this.getStore().writeNoteDraft(id,{base:memo,content,html,images,selection,references,...(materialIds!==undefined?{materialIds:Core.materialIds(materialIds,memo.id)}:{}),longMode:true,promote:!Core.isDocument(memo)},{createOnly:true});
      const opened=[...this.windows.values()].find(e=>e.id===id);
      if(opened){opened.window.webContents.send('note-window:changed');opened.window.focus();return true;}
    }
    const geometry=fitWindowBounds(requested||(composeBounds?{width:composeBounds.width,height:composeBounds.height}:null),screen,{width:544,height:774,minWidth:360,minHeight:420});
    const view=new BrowserWindow({...geometry.bounds,frame:false,minWidth:geometry.minWidth,minHeight:geometry.minHeight,title:'Fomo · 笔记',backgroundColor:'#fafafa',show:false,alwaysOnTop:floating,skipTaskbar:floating,autoHideMenuBar:true,icon:path.join(this.root,'desktop/assets/icon.png'),webPreferences:{preload:path.join(this.root,'desktop/note-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
    require('./diagnostics.cjs').tagWindow(view,'note');
    bindWindowWorkArea(view,screen,{minWidth:360,minHeight:420});
    require('./writing-window-controls.cjs').installWindowControls(view);
    this.windows.set(view.webContents.id,{window:view,id,expand:!!expand});view.__fomoCustomContextMenu=true;installEditContextMenu(view);
    require('./renderer-recovery.cjs').closeCrashedChild(view,{before:()=>{const entry=this.windows.get(view.webContents.id);if(entry)entry.allowClose=true;}});
    view.on('close',event=>{
      const entry=this.windows.get(view.webContents.id);if(!entry||entry.allowClose)return;
      if(entry.saving){event.preventDefault();if(entry.longMode)view.webContents.send('note-window:request-close');return;}
      if(!entry.dirty){if(entry.longMode&&!entry.closeReady){event.preventDefault();view.webContents.send('note-window:request-close');}return;}event.preventDefault();if(!entry.closeReady){view.webContents.send('note-window:request-close');return;}if(entry.confirming)return;entry.confirming=true;
      dialog.showMessageBox(view,{type:'question',title:'保留未保存的修改',message:'这条笔记还有未保存的修改。',detail:'继续编辑可保留当前文字和附件；放弃后不会修改已保存的笔记。',buttons:['继续编辑','放弃修改并关闭','保留草稿并关闭'],defaultId:0,cancelId:0,noLink:true}).then(async result=>{if(view.isDestroyed())return;if(result.response===2&&entry.lastDraft){entry.allowClose=true;view.close();return;}if(result.response===1){const cleared=await this.getStore().clearNoteDraftIfMatches(entry.id,entry.lastDraft);if(!cleared)throw Error('恢复草稿已变化，请重新打开后确认');entry.allowClose=true;view.close();}}).catch(error=>{if(!view.isDestroyed())dialog.showMessageBox(view,{type:'error',message:'未能放弃恢复草稿',detail:error.message}).catch(()=>{});}).finally(()=>{entry.confirming=false;entry.closeReady=false;});
    });
    view.setMenu(null);
    installExternalLinks(view.webContents);
    view.webContents.on('will-navigate',(event,url)=>{if(url!==VIEW)event.preventDefault();});
    view.webContents.on('will-attach-webview',event=>event.preventDefault());
    const contentsId=view.webContents.id;
    // webContents may already be destroyed when the native closed event fires.
    view.once('closed',()=>this.windows.delete(contentsId));
    view.once('ready-to-show',()=>view.show());
    try{await view.loadURL(VIEW);view.show();view.focus();onShown?.(view);return true;}catch(error){view.destroy();throw error;}
  }
  hasPendingEdits(){return [...this.windows.values()].some(entry=>!entry.window.isDestroyed()&&(entry.dirty||entry.saving));}
  focusPending(){const entry=[...this.windows.values()].find(entry=>!entry.window.isDestroyed()&&(entry.dirty||entry.saving));if(entry){if(entry.window.isMinimized())entry.window.restore();entry.window.show();entry.window.focus();}}
  notify(){for(const {window}of this.windows.values())if(!window.isDestroyed())window.webContents.send('note-window:changed');this.floatTray?.notify();}
  close(){this.floatTray?.close();for(const {window}of [...this.windows.values()])if(!window.isDestroyed())window.close();}
}
module.exports={NoteWindows,VIEW};
