'use strict';
const {contextBridge,ipcRenderer,webUtils}=require('electron');
contextBridge.exposeInMainWorld('localFiles',{
  request:(op,data)=>ipcRenderer.invoke('local:action',op,data),
  openDropped:file=>{const path=webUtils.getPathForFile(file);return path?ipcRenderer.invoke('local:drop',path):Promise.resolve({error:'请选择拖入的本地 Markdown 文件'});},
  onResult:fn=>ipcRenderer.on('local:open-result',(_,id)=>fn(id))
});
contextBridge.exposeInMainWorld('memoNote',{
  writingDisplay:legacy=>ipcRenderer.invoke('writing:display-get',legacy),
  updateWritingDisplay:patch=>ipcRenderer.invoke('writing:display-update',patch),
  onWritingDisplayChanged:callback=>ipcRenderer.on('writing:display-changed',(_,value)=>callback(value)),
  onWritingSwitch:callback=>ipcRenderer.on('note-window:switch',()=>callback()),
  writingLibrary:(filter,query,limit)=>ipcRenderer.invoke('note-window:writing-library',filter,query,limit),
  openWriting:(kind,id,newWindow=false)=>ipcRenderer.invoke('note-window:open-writing',kind,id,newWindow),
  onWindowState:callback=>ipcRenderer.on('writing-window:state',(_event,state)=>callback(state)),
  windowAction:action=>ipcRenderer.invoke('note-window:window-action',action),
  onPreviewReload:callback=>ipcRenderer.on('dev-preview:reload',()=>callback()),
  newDocument:payload=>ipcRenderer.invoke('note-window:new-document',payload),
  copyText:value=>ipcRenderer.invoke('note-window:copy-text',value),
  editClipboard:action=>ipcRenderer.invoke('note-window:edit-clipboard',action),
  writeClipboard:payload=>ipcRenderer.invoke('note-window:write-clipboard',payload),
  readClipboardText:()=>ipcRenderer.invoke('note-window:read-clipboard-text'),
  exportMarkdown:payload=>ipcRenderer.invoke('note-window:export-markdown',payload),
  writeDraft:value=>ipcRenderer.invoke('note-window:write-draft',value),
  discardDraft:value=>ipcRenderer.invoke('note-window:discard-draft',value),
  onRequestClose:callback=>ipcRenderer.on('note-window:request-close',()=>callback()),
  editState:value=>ipcRenderer.invoke('note-window:edit-state',value),
  writingMode:value=>ipcRenderer.invoke('note-window:writing-mode',value),
  compose:()=>ipcRenderer.invoke('note-window:compose'),
  close:()=>ipcRenderer.invoke('note-window:close'),
  read:()=>ipcRenderer.invoke('note-window:read'),
  setFloating:value=>ipcRenderer.invoke('note-window:float',value),
  edit:()=>ipcRenderer.invoke('note-window:edit'),
  undoPromotion:()=>ipcRenderer.invoke('note-window:undo-promotion'),
  save:payload=>ipcRenderer.invoke('note-window:save',payload),
  open:id=>ipcRenderer.invoke('note-window:open',id),
  onChange:callback=>ipcRenderer.on('note-window:changed',()=>callback())
});
