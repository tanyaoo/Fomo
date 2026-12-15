'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('memoNote',{
  onWritingSwitch:callback=>ipcRenderer.on('note-window:switch',()=>callback()),
  writingLibrary:(filter,query,limit)=>ipcRenderer.invoke('note-window:writing-library',filter,query,limit),
  openWriting:(kind,id,newWindow=false)=>ipcRenderer.invoke('note-window:open-writing',kind,id,newWindow),
  onWindowState:callback=>ipcRenderer.on('writing-window:state',(_event,state)=>callback(state)),
  windowAction:action=>ipcRenderer.invoke('note-window:window-action',action),
  onPreviewReload:callback=>ipcRenderer.on('dev-preview:reload',()=>callback()),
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
  save:payload=>ipcRenderer.invoke('note-window:save',payload),
  open:id=>ipcRenderer.invoke('note-window:open',id),
  onChange:callback=>ipcRenderer.on('note-window:changed',()=>callback())
});
