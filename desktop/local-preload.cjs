'use strict';
const {ipcRenderer,contextBridge}=require('electron');
contextBridge.exposeInMainWorld('localFiles',{
  request:(op,data)=>ipcRenderer.invoke('local:action',op,data),
  onResult:fn=>ipcRenderer.on('local:open-result',(_,id)=>fn(id)),
  onClose:fn=>ipcRenderer.on('local:close',()=>fn())
});
