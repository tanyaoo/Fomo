'use strict';
const {contextBridge,ipcRenderer,webUtils}=require('electron');
contextBridge.exposeInMainWorld('localFiles',{
  request:(op,data)=>ipcRenderer.invoke('local:action',op,data),
  openDropped:file=>{const path=webUtils.getPathForFile(file);return path?ipcRenderer.invoke('local:drop',path):Promise.resolve({error:'请选择拖入的本地 Markdown 文件'});},
  onResult:fn=>ipcRenderer.on('local:open-result',(_,id)=>fn(id))
});
contextBridge.exposeInMainWorld('memoCompose',{
  fetchClipboardImage:url=>ipcRenderer.invoke('writing:clipboard-image',url),
  writingDisplay:legacy=>ipcRenderer.invoke('writing:display-get',legacy),
  updateWritingDisplay:patch=>ipcRenderer.invoke('writing:display-update',patch),
  onWritingDisplayChanged:callback=>ipcRenderer.on('writing:display-changed',(_,value)=>callback(value)),
  writingLibrary:(filter,query,limit)=>ipcRenderer.invoke('compose:writing-library',filter,query,limit),
  openWriting:(kind,id,newWindow=false)=>ipcRenderer.invoke('compose:open-writing',kind,id,newWindow),
  onWindowState:callback=>ipcRenderer.on('writing-window:state',(_event,state)=>callback(state)),
  windowAction:action=>ipcRenderer.invoke('compose:window-action',action),
  onPreviewReload:callback=>ipcRenderer.on('dev-preview:reload',()=>callback()),
  newWindow:()=>ipcRenderer.invoke('compose:new-window'),
  newDocument:payload=>ipcRenderer.invoke('compose:new-document',payload),
  copyText:value=>ipcRenderer.invoke('compose:copy-text',value),
  editClipboard:action=>ipcRenderer.invoke('compose:edit-clipboard',action),
  writeClipboard:payload=>ipcRenderer.invoke('compose:write-clipboard',payload),
  readClipboardText:()=>ipcRenderer.invoke('compose:read-clipboard-text'),
  exportMarkdown:payload=>ipcRenderer.invoke('compose:export-markdown',payload),
  save:payload=>ipcRenderer.invoke('compose:save',payload),
  readDraft:()=>ipcRenderer.invoke('compose:read-draft'),
  recentWriting:()=>ipcRenderer.invoke('compose:recent-writing'),
  openRecent:id=>ipcRenderer.invoke('compose:open-recent',id),
  discardChanges:id=>ipcRenderer.invoke('compose:discard-changes',id),
  writeDraft:value=>ipcRenderer.invoke('compose:write-draft',value),
  close:hasDraft=>ipcRenderer.invoke('compose:close',hasDraft),
  onFocusEditor:callback=>ipcRenderer.on('compose:focus-editor',()=>callback()),
  onRequestClose:callback=>{const listener=()=>callback();ipcRenderer.on('compose:request-close',listener);return ()=>ipcRenderer.removeListener('compose:request-close',listener);},
  pin:value=>ipcRenderer.invoke('compose:pin',value),
  setWritingMode:value=>ipcRenderer.invoke('compose:writing-mode',value),
  tags:()=>ipcRenderer.invoke('compose:tags'),
  references:(query,excludeId)=>ipcRenderer.invoke('compose:references',query,excludeId),
  preferences:()=>ipcRenderer.invoke('compose:preferences'),
  takeDraft:token=>ipcRenderer.invoke('compose:take-draft',token),
  draftLoaded:token=>ipcRenderer.invoke('compose:draft-loaded',token),
  onPreferencesChanged:callback=>{const listener=()=>callback();ipcRenderer.on('compose:preferences-changed',listener);return ()=>ipcRenderer.removeListener('compose:preferences-changed',listener);}
});
