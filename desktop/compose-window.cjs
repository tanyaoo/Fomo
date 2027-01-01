'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {trustedWindowFrame}=require('./ipc-boundary.cjs');
const fs=require('node:fs/promises');
const fsSync=require('node:fs');
const {BrowserWindow,ipcMain,screen,dialog}=require('electron');
const {fitWindowBounds,bindWindowWorkArea}=require('./window-geometry.cjs');
const Core=require('../dist/core.js');
const {installEditContextMenu}=require('./edit-context-menu.cjs');
const {installExternalLinks}=require('./external-links.cjs');
const {randomUUID}=require('node:crypto');
const {createMemoId,memoIdCreated}=require('./memo-id.cjs');
const {FileStore}=require('./file-store.cjs');
class ComposeWindow {
  constructor({root,getStore,onSaved,onShowPublished,boundsFile,getNewNoteCloseAfterPublish,canOpen,manager=null,sessionId=null}){
    this.manager=manager||this;this.sessionId=sessionId;this.handlers=new Map();this.viewURL=pathToFileURL(path.join(root,'dist/compose.html')).href;
    this.options={root,getStore,onSaved,onShowPublished,boundsFile,getNewNoteCloseAfterPublish,canOpen};
    if(!manager)this.sessions=new Set();this.manager.sessions.add(this);
    if(sessionId){
      let previous,adapter;
      const canonical=getStore;
      getStore=()=>{
        const base=canonical();
        if(base!==previous){
          previous=base;
          const drafts=new FileStore(path.join(base.directory,'compose-drafts',sessionId));
          const methods=new Set(['composeDraft','readComposeDraft','ensureComposeDraftId','replaceComposeDraftIfMatches','clearComposeDraftIfMatches','removeBlankSessionDraft']);
          adapter=new Proxy(base,{get(target,key){const owner=methods.has(key)?drafts:target,value=owner[key];return typeof value==='function'?value.bind(owner):value;}});
        }
        return adapter;
      };
    }
    const handle=(channel,callback)=>{this.handlers.set(channel,callback);if(!manager)ipcMain.handle(channel,(event,...args)=>{const session=[...this.sessions].find(item=>trustedWindowFrame(event,item.window,item.viewURL,{allowSearch:true}));if(!session)throw Error('拒绝非新建窗口请求');return session.handlers.get(channel)(event,...args);});};
    this.root=root;this.getStore=getStore;this.onSaved=onSaved;this.onShowPublished=onShowPublished;this.boundsFile=boundsFile;this.getNewNoteCloseAfterPublish=getNewNoteCloseAfterPublish;this.window=null;this.opening=false;this.saveTimer=null;this.restoring=false;this.pendingDetach=null;this.longMode=false;this.shortBounds=null;
    this.canOpen=canOpen||(()=>true);this.detaching=false;
    const authorize=event=>{if(!trustedWindowFrame(event,this.window,this.viewURL,{allowSearch:true}))throw Error('拒绝非新建窗口请求');};
    handle('compose:window-action',(event,action)=>{authorize(event);return require('./writing-window-controls.cjs').windowAction(this.window,action);});
    handle('compose:new-document',(event,payload)=>{authorize(event);return this.manager.newWindow(this.window.getBounds(),payload??{});});
    handle('compose:new-window',async event=>{authorize(event);return this.manager.newWindow(this.window.getBounds());});
    handle('compose:copy-text',(event,value)=>{authorize(event);return require('./writing-files.cjs').copyText(value);});
    handle('compose:edit-clipboard',(event,action)=>{authorize(event);if(!['cut','copy','paste'].includes(action))throw Error('不支持的编辑操作');this.window.webContents[action]();return true;});
    handle('compose:write-clipboard',(event,payload)=>{authorize(event);return require('./writing-files.cjs').writeClipboard(payload);});
    handle('compose:read-clipboard-text',event=>{authorize(event);return require('./writing-files.cjs').readClipboardText();});
    handle('compose:export-markdown',(event,payload)=>{authorize(event);return require('./writing-files.cjs').exportMarkdown(this.window,payload);});
    handle('compose:save',async(event,payload)=>{authorize(event);return this.save(payload);});
    handle('compose:read-draft',async event=>{authorize(event);const store=this.getStore(),draft=await store.ensureComposeDraftId();const state=await store.readState(),saved=Core.resolveRef(state.memos,draft.submissionId);if(draft.base){if(draft.base.id!==draft.submissionId)throw Error('恢复草稿标识不一致，原文件已保留');Core.validate({memos:[draft.base]});if(saved&&!saved.deleted&&saved.content===draft.content.trim()&&saved.html===draft.html&&JSON.stringify(saved.images)===JSON.stringify(draft.images)&&JSON.stringify(saved.materialIds||[])===JSON.stringify(draft.materialIds||[]))return {...draft,base:saved};return draft;}if(!saved){if(!/^\d{14}-[a-f0-9]{16}$/.test(draft.submissionId)){const recovered={...draft,submissionId:createMemoId()};if(!await store.replaceComposeDraftIfMatches(draft,recovered))throw Error('草稿已变化，请重新打开新建窗口');return recovered;}return draft;}if(saved.content!==draft.content.trim()||saved.html!==draft.html||JSON.stringify(saved.images)!==JSON.stringify(draft.images)||JSON.stringify(saved.materialIds||[])!==JSON.stringify(draft.materialIds||[])){const recovered={...draft,submissionId:createMemoId()};if(!await store.replaceComposeDraftIfMatches(draft,recovered))throw Error('草稿已变化，请重新打开新建窗口');return recovered;}if(!await store.clearComposeDraftIfMatches(draft))throw Error('草稿已变化，请重新打开新建窗口');return store.ensureComposeDraftId();});
    handle('compose:discard-changes',async(event,id)=>{
      authorize(event);
      const store=this.getStore(),draft=await store.readComposeDraft();
      if(!draft?.submissionId)return;
      if(draft.submissionId!==id||!await store.clearComposeDraftIfMatches(draft))throw Error('恢复记录已变化，当前内容已保留');
    });
    handle('compose:write-draft',async(event,value)=>{authorize(event);return this.getStore().composeDraft(value);});
    handle('compose:agent-library-plan',async(event,question,priorIds,expansion=[])=>{authorize(event);if(typeof question!=='string'||!question.trim()||question.length>2000)throw Error('本机查询无效');const context=require('../dist/ai-context.js'),state=await this.manager.getStore().readState(),draft=await this.getStore().readComposeDraft();return context.writingLibraryPlan(state.memos,question,{priorIds,expansion:expansion.length?require('./ai-context-expansion.cjs').normalizeExpansion(JSON.stringify(expansion)):[],exclude:[draft?.base?.id||draft?.submissionId].filter(Boolean)});});
    handle('compose:workspace-action',async(event,call,anchors=[])=>{authorize(event);const state=await this.manager.getStore().readState(),draft=await this.getStore().readComposeDraft();return require('./workspace-agent.cjs').runWorkspaceCall(state.memos,call,{writing:true,anchors:Array.isArray(anchors)?anchors:[],exclude:[draft?.base?.id||draft?.submissionId].filter(Boolean)});});
    handle('compose:agent-local-query',async(event,question,priorSearch,anchorIds=[])=>{authorize(event);if(typeof question!=='string'||!question.trim()||question.length>2000)throw Error('本机查询无效');const context=require('../dist/ai-context.js'),route=context.routeConversation(question,priorSearch?{local:true,localSearch:context.cleanLocalSearch(priorSearch)}:{},Array.isArray(anchorIds)?anchorIds:[]);if(!['stats','search','overview','tags','related','topics'].includes(route.kind))throw Error('该问题需要对话分析');const state=await this.manager.getStore().readState();return require('./workspace-query.cjs').executeWorkspaceQuery(state.memos,route);});
    handle('compose:writing-library',async(event,filter,query,limit)=>{
      authorize(event);
      const result=await require('./writing-library.cjs').listWriting(this.manager.getStore(),filter,query,limit);
      const draft=await this.getStore().readComposeDraft();
      return {...result,current:draft?.base?{kind:'note',id:draft.base.id}:{kind:'compose',id:this.sessionId||''}};
    });
    handle('compose:open-writing',async(event,kind,id,newWindow=false)=>{
      authorize(event);
      if(kind==='compose')return this.manager.openWritingDraft(id,this.window.getBounds());
      const state=await this.getStore().readState();
      if(kind!=='note'||!state.memos.some(note=>note.id===id&&!note.deleted))throw Error('文稿已不存在');
      const shown=await this.onShowPublished(id,this.window.getBounds());
      if(shown&&!newWindow)await this.handlers.get('compose:close')(event);
      return shown;
    });
    handle('compose:recent-writing',async event=>{authorize(event);const state=await this.getStore().readState();return state.memos.filter(m=>!m.deleted&&Core.isDocument(m)).sort((a,b)=>Date.parse(b.updated||b.created)-Date.parse(a.updated||a.created)).slice(0,12).map(m=>({id:m.id,title:Core.documentTitle(m),updated:m.updated||m.created}));});
    handle('compose:open-recent',async(event,id)=>{authorize(event);if(typeof id!=='string')throw Error('文稿无效');const state=await this.getStore().readState();if(!state.memos.some(m=>m.id===id&&!m.deleted&&Core.isDocument(m)))throw Error('文稿已不存在');if(!this.onShowPublished)throw Error('当前无法打开文稿');return this.onShowPublished(id,this.window.getBounds());});
    handle('compose:close',async event=>{
      authorize(event);
      const owner=this.window,store=this.getStore();
      try{
        const draft=await store.readComposeDraft();
        if(this.placeholderId&&draft?.submissionId===this.placeholderId&&!draft.base){
          await store.removeBlankSessionDraft(this.placeholderId);
        }else if(draft?.base&&draft.base.id===draft.submissionId){
          const {memos}=await store.readState();
          const saved=memos.find(memo=>memo.id===draft.submissionId&&!memo.deleted);
          if(saved?.content===draft.content.trim()&&saved.html===draft.html&&JSON.stringify(saved.images)===JSON.stringify(draft.images)){
            await store.clearComposeDraftIfMatches(draft);
          }
        }
      }catch(error){console.error('未能清理已保存文稿的恢复记录：'+error.message);}
      if(this.window===owner)this.close();
      return true;
    });
    handle('compose:pin',(event,value)=>{authorize(event);if(!this.window)return false;return require('./writing-window-controls.cjs').setWindowPinned(this.window,value===true);});
    handle('compose:writing-mode',(event,value)=>{authorize(event);if(typeof value!=='boolean')throw Error('写作模式无效');const win=this.window;win.__fomoCustomContextMenu=value;if(value===this.longMode)return value;if(win.isMaximized()||win.isFullScreen()){this.longMode=value;return value;}if(value){this.shortBounds=win.getBounds();clearTimeout(this.saveTimer);this.longMode=true;win.setBounds(require('./writing-window-controls.cjs').longWritingBounds(win,screen));}else{const previous=this.shortBounds;this.longMode=false;this.shortBounds=null;if(previous){const area=screen.getDisplayMatching(previous).workArea,width=Math.min(previous.width,area.width),height=Math.min(previous.height,area.height);win.setBounds({x:Math.min(Math.max(previous.x,area.x),area.x+area.width-width),y:Math.min(Math.max(previous.y,area.y),area.y+area.height-height),width,height});}this.scheduleBounds();}return this.longMode;});
    handle('compose:tags',async event=>{
      authorize(event);const state=await this.getStore().readState(),tags=new Set(state.extraTags||[]),recent=Core.recentTagSuggestions(state.memos);
      for(const memo of state.memos){if(memo.deleted)continue;for(const tag of Core.tagsOf(memo.content))tags.add(tag);}
      const all=[...new Set([...tags].flatMap(tag=>tag.split('/').map((_,i)=>tag.split('/').slice(0,i+1).join('/'))))];
      return all.map(tag=>({tag,recentIndex:recent.indexOf(tag)})).sort((a,b)=>a.tag.localeCompare(b.tag,'zh-CN'));
    });
    handle('compose:references',async(event,query,excludeId)=>{
      authorize(event);if(typeof query!=='string'||query.length>200)throw Error('引用搜索无效');
      const state=await this.getStore().readState(),active=state.memos.filter(m=>!m.deleted&&m.id!==excludeId).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)),matches=query.trim()?active.filter(m=>m.content&&Core.matches(m.content,query)):active.slice(0,10).filter(m=>m.content);return matches.map(m=>({id:m.id,content:m.content,created:m.created}));
    });
    handle('compose:preferences',async event=>{authorize(event);const state=await this.getStore().readState();return {theme:state.theme,display:Core.displayPreferences(state.display)};});
    handle('compose:take-draft',(event,token)=>{authorize(event);const pending=this.pendingDetach;if(!pending||pending.token!==token)throw Error('草稿已失效');return {...pending.payload,images:[...pending.payload.images]};});
    handle('compose:draft-loaded',async(event,token)=>{authorize(event);const pending=this.pendingDetach;if(!pending||pending.token!==token)return false;await this.getStore().composeDraft(pending.payload);if(this.pendingDetach!==pending)return false;this.pendingDetach=null;clearTimeout(pending.timer);pending.resolve({ok:true});return true;});

  }
  notifyPreferences(){for(const session of this.manager.sessions)if(session.window&&!session.window.isDestroyed())session.window.webContents.send('compose:preferences-changed');}
  hasOpenWindows(){return !!this.manager.creating||[...this.manager.sessions].some(session=>session.detaching||session.opening||(session.window&&!session.window.isDestroyed()));}
  closeAll(){for(const session of [...this.manager.sessions])session.close();}
  focusOpenWindow(){const session=[...this.manager.sessions].find(item=>!item.opening&&item.window&&!item.window.isDestroyed());return session?session.open():false;}
  async defaultBounds(){return this.window&&!this.window.isDestroyed()?(this.longMode&&this.shortBounds?this.shortBounds:this.window.getBounds()):this.readBounds();}
  async newWindow(anchor,initial=null){
    const manager=this.manager;manager.creating=(manager.creating||0)+1;
    const operation=(manager.newWindows||Promise.resolve()).catch(()=>{}).then(async()=>{
      if(!manager.canOpen())return false;
      if(!initial&&!manager.window&&!manager.opening){const draft=await manager.getStore().readComposeDraft();if(!draft||(!draft.content.trim()&&!draft.images.length&&!draft.materialIds?.length))return manager.open(null,anchor);}
      const session=new ComposeWindow({...manager.options,manager,sessionId:randomUUID()});
      try{
        if(initial){
          const {content='',html='',images=[],references=[]}=initial;const materialIds=Core.materialIds(initial.materialIds),startLong=initial.startLong!==false;
          const submissionId=createMemoId();
          if(!content&&!html&&!images.length&&!references.length&&!materialIds.length)session.placeholderId=submissionId;
          await session.getStore().composeDraft({content,html,images,references,...(materialIds.length?{materialIds}:{}),submissionId,longMode:startLong,startLong,scrollTop:0,selection:initial.selection||{anchor:1,head:1}});
        }
        return await session.open(null,anchor);
      }catch(error){session.close();manager.sessions.delete(session);throw error;}
    });manager.newWindows=operation;try{return await operation;}finally{manager.creating--;}
  }
  async openWritingDraft(id,anchor){
    const {SESSION}=require('./writing-library.cjs');
    if(typeof id!=='string'||(id!==''&&!SESSION.test(id)))throw Error('草稿无效');
    if(!this.canOpen())return false;
    if(id==='')return this.open(null,anchor);
    const active=[...this.sessions].find(session=>session.sessionId===id);
    if(active)return active.open(null,anchor);
    const store=new FileStore(path.join(this.getStore().directory,'compose-drafts',id));
    const draft=await store.readComposeDraft();
    if(!draft||(!draft.content.trim()&&!draft.images.length&&!draft.materialIds?.length))throw Error('草稿已不存在');
    const existing=[...this.sessions].find(session=>session.sessionId===id);
    if(existing)return existing.open(null,anchor);
    const session=new ComposeWindow({...this.options,manager:this,sessionId:id});
    return session.open(null,anchor);
  }
  async readBounds(){
    let saved=null;try{saved=JSON.parse(await fs.readFile(this.boundsFile,'utf8'));}catch{}
    return fitWindowBounds(saved,screen,{width:544,height:460,minWidth:420,minHeight:420,center:true}).bounds;
  }
  scheduleBounds(){
    if(this.restoring||this.longMode||!this.window||this.window.isDestroyed()||this.window.isMaximized()||this.window.isFullScreen()||this.window.isMinimized())return;
    clearTimeout(this.saveTimer);this.saveTimer=setTimeout(()=>this.writeBounds(),250);
  }
  writeBounds(){
    if(!this.boundsFile||!this.window||this.window.isDestroyed()||this.window.isMaximized()||this.window.isFullScreen()||this.window.isMinimized())return;
    try{fsSync.writeFileSync(this.boundsFile,JSON.stringify(this.longMode&&this.shortBounds?this.shortBounds:this.window.getBounds()));}catch(error){console.error('保存新建窗口位置失败：'+error.message);}
  }
  beside(anchor,bounds){
    const area=screen.getDisplayMatching(anchor).workArea,width=Math.min(bounds.width,area.width),height=Math.min(bounds.height,area.height);
    return {width,height,x:Math.min(Math.max(anchor.x+anchor.width+12,area.x),area.x+area.width-width),y:Math.min(Math.max(anchor.y,area.y),area.y+area.height-height)};
  }
  // Quick capture operates on one session only. Other drafts remain in the writing library.
  async open(draft=null,anchor=null){
    if(!this.canOpen()||this.opening)return false;
    if(this.window&&!this.window.isDestroyed()){if(this.window.isMinimized())this.window.restore();if(anchor)this.window.setBounds(this.beside(anchor,this.window.getBounds()));this.window.show();this.window.focus();this.window.webContents.focus();this.window.webContents.send('compose:focus-editor');return true;}
    this.opening=true;
    try{
    let bounds=await this.readBounds();if(anchor)bounds=this.beside(anchor,bounds);this.restoring=true;const geometry=fitWindowBounds(bounds,screen,{minWidth:420,minHeight:420});
    const window=new BrowserWindow({...geometry.bounds,frame:false,resizable:true,minWidth:geometry.minWidth,minHeight:geometry.minHeight,backgroundColor:'#ffffff',show:false,title:'Fomo · 新建',webPreferences:{preload:path.join(this.root,'desktop/compose-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
    this.window=require('./diagnostics.cjs').tagWindow(window,'compose');bindWindowWorkArea(window,screen,{minWidth:420,minHeight:420});require('./writing-window-controls.cjs').installWindowControls(window);installEditContextMenu(window);window.setMenu(null);installExternalLinks(window.webContents);
    window.webContents.on('will-navigate',(event,url)=>{if(url!==window.webContents.getURL())event.preventDefault();});
    window.webContents.on('will-attach-webview',event=>event.preventDefault());
    window.on('resize',()=>this.scheduleBounds());window.on('move',()=>this.scheduleBounds());
    require('./renderer-recovery.cjs').closeCrashedChild(window,{before:()=>{clearTimeout(this.saveTimer);window.__fomoAllowClose=true;}});
    window.on('close',event=>{if(!window.__fomoAllowClose){event.preventDefault();window.webContents.send('compose:request-close');return;}clearTimeout(this.saveTimer);this.writeBounds();});
    window.once('closed',()=>{if(this.window!==window)return;this.window=null;if(this.manager!==this)this.manager.sessions.delete(this);this.longMode=false;this.shortBounds=null;const pending=this.pendingDetach;if(pending){this.pendingDetach=null;clearTimeout(pending.timer);pending.reject(Error('新窗口在接收草稿前已关闭'));}});
    await window.loadFile(path.join(this.root,'dist/compose.html'),draft?.token?{query:{draft:draft.token}}:undefined);this.restoring=false;if(this.window!==window||window.isDestroyed())throw Error('新建窗口已关闭');window.show();window.focus();window.webContents.focus();window.webContents.send('compose:focus-editor');return true;
    }finally{this.opening=false;this.restoring=false;}
  }
  toggle(){
    if(this.opening)return true;
    if(this.window&&!this.window.isDestroyed()&&this.window.isMinimized()){this.window.restore();this.window.show();this.window.focus();this.window.webContents.focus();this.window.webContents.send('compose:focus-editor');return true;}
    if(this.window&&!this.window.isDestroyed()&&this.window.isVisible()){this.window.hide();return false;}
    this.open();return true;
  }
  async detachDraft(payload){
    if(!this.canOpen())return {ok:false,reason:'busy'};
    if(this.detaching||this.opening||(this.window&&!this.window.isDestroyed()))return {ok:false,reason:'compose-open'};
    this.detaching=true;
    try{
    const existing=await this.getStore().readComposeDraft();
    if(existing&&(existing.content.trim()||existing.images.length)){const opened=await this.open();return {ok:false,reason:opened?'compose-draft':'busy'};}
    if(this.opening||(this.window&&!this.window.isDestroyed()))return {ok:false,reason:'compose-open'};
    const content=String(payload?.content||''),html=String(payload?.html||''),images=Array.isArray(payload?.images)?payload.images:[];
    if(content.length>1_000_000||html.length>2_000_000)throw Error('草稿内容过长');
    if(images.some(src=>typeof src!=='string'||src.length>12_000_000||!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)))throw Error('图片格式无效');
    const token=randomUUID();let resolveReady,rejectReady;
    const ready=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
    this.pendingDetach={token,payload:{content,html,images,submissionId:createMemoId()},resolve:resolveReady,reject:rejectReady,timer:null};
    this.pendingDetach.timer=setTimeout(()=>{const pending=this.pendingDetach;if(!pending||pending.token!==token)return;this.pendingDetach=null;pending.reject(Error('新窗口接收草稿超时'));this.close();},8000);
    try{
      await this.open({token});
      return await ready;
    }catch(error){
      const pending=this.pendingDetach;if(pending?.token===token){this.pendingDetach=null;clearTimeout(pending.timer);}
      this.close();throw error;
    }
    }finally{this.detaching=false;}
  }
  async save(payload){
    const owner=this.window;
    if(!payload||typeof payload.content!=='string'||typeof payload.html!=='string')throw Error('笔记内容无效');
    const content=payload.content.trim(),images=Array.isArray(payload.images)?payload.images:[];if(!content&&!images.length)throw Error('还没有内容');
    if(content.length>Core.NOTE_LIMITS.text||payload.html.length>Core.NOTE_LIMITS.html)throw Error('笔记内容过长');
    if(images.some(src=>typeof src!=='string'||src.length>12_000_000||!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)))throw Error('图片格式无效');
    const sizes=images.map(src=>{const data=src.slice(src.indexOf(',')+1);return data.length*3/4-(data.endsWith('==')?2:data.endsWith('=')?1:0);});
    if(sizes.some(size=>size>8*1024*1024))throw Error('单张图片请不超过 8 MB');
    if(sizes.reduce((sum,size)=>sum+size,0)>32*1024*1024)throw Error('图片总大小请不超过 32 MB');
    if(payload.asCopy===true){
      const store=this.getStore(),state=await store.readState(),now=new Date().toISOString();
      const memo={id:createMemoId(),form:"document",content,html:payload.html,images,created:now,updated:now,deleted:false,starred:false,references:[]};
      if(payload.materialIds?.length)memo.materialIds=Core.materialIds(payload.materialIds,memo.id);memo.references=Core.refsOf(memo);const desired=JSON.parse(JSON.stringify(state));desired.memos.unshift(memo);
      await store.save(state,desired);this.onSaved?.(memo.id);return {copy:true,memo};
    }
    let documentIntent=this.longMode,extras=[],materialIds=Core.materialIds(payload.materialIds);
    const store=this.getStore(),submissionId=payload.submissionId||createMemoId();
    if(payload.submissionId){const draft=await store.readComposeDraft();documentIntent ||= !!draft?.startLong;extras=draft?.references||[];if(!draft||draft.submissionId!==submissionId||draft.content.trim()!==content||draft.html!==payload.html||JSON.stringify(draft.images)!==JSON.stringify(images)||JSON.stringify(draft.materialIds||[])!==JSON.stringify(materialIds))throw Error('草稿已变化，请重新保存');}
    const state=await store.readState(),desired=JSON.parse(JSON.stringify(state)),now=new Date().toISOString(),existing=state.memos.find(item=>item.id===submissionId);
    const continuing=payload.base;
    const checkLatest=latest=>{
      const target=latest.memos.find(item=>item.id===submissionId);
      if(!target||target.deleted||JSON.stringify(Core.validate({memos:[payload.base]}).memos[0])!==JSON.stringify(target))throw Error('原笔记已在其他窗口修改或移除，当前草稿已保留');
    };
    if(continuing)checkLatest(state);
    if(!continuing&&existing&&(existing.content!==content||existing.html!==payload.html||JSON.stringify(existing.images)!==JSON.stringify(images)||JSON.stringify(existing.materialIds||[])!==JSON.stringify(materialIds)))throw Error('笔记标识冲突，草稿已保留。请关闭并重新打开新建窗口后继续保存');
    const memo=existing?{...existing}:{id:submissionId,form:documentIntent?'document':'note',content,html:payload.html,created:memoIdCreated(submissionId)||now,updated:now,starred:false,deleted:false,images,references:extras};
    if(payload.materialIds!==undefined){if(materialIds.length)memo.materialIds=Core.materialIds(materialIds,memo.id);else delete memo.materialIds;}
    let committed=state;
    if(continuing){
      const inline=new Set([...Core.memoIds(memo.content),...Core.memoIds(memo.html)]);
      memo.references=(memo.references||[]).filter(id=>!inline.has(id));
      Object.assign(memo,{content,html:payload.html,images,updated:now});memo.references=Core.refsOf(memo);desired.memos[desired.memos.findIndex(item=>item.id===memo.id)]=memo;committed=await store.save(state,desired,{checkLatest});}
    else if(!existing){memo.references=Core.refsOf(memo);desired.memos.unshift(memo);committed=await store.save(state,desired);}
    if(documentIntent||continuing){
      const saved=committed.memos.find(item=>item.id===memo.id);
      let draftUpdated=false;
      try{
        const draft=await store.readComposeDraft();
        draftUpdated=await store.replaceComposeDraftIfMatches({submissionId,content,html:payload.html,images,materialIds},{...draft,base:saved,longMode:this.longMode});
      }catch(error){console.error('文稿恢复草稿更新失败：'+error.message);}
      this.onSaved?.(memo.id);return {id:memo.id,memo:saved,draftUpdated};
    }
    try{if(payload.submissionId)await store.clearComposeDraftIfMatches({submissionId,content,html:payload.html,images,materialIds});}
    catch(error){await dialog.showMessageBox(owner,{type:'warning',title:'笔记已保存',message:'笔记已保存，但旧草稿未能清除。',detail:'下次打开新建窗口时可能再次看到旧草稿，请勿重复保存。'});}
    const closeAfterPublish=this.getNewNoteCloseAfterPublish?.()===true;
    if(this.window===owner){
      if(closeAfterPublish)this.close();
      else if(this.onShowPublished){
        try{const bounds=owner&&!owner.isDestroyed()?owner.getBounds():null;const shown=await this.onShowPublished(memo.id,bounds);if(shown)this.close();}
        catch(error){console.error('发布后展示笔记失败：'+error.message);}
      }else this.close();
    }
    this.onSaved?.(memo.id);return memo.id;
  }
  close(){if(this.window&&!this.window.isDestroyed()){this.window.__fomoAllowClose=true;this.window.close();}else this.window=null;}
}
module.exports={ComposeWindow};
