'use strict';
const {ipcRenderer,contextBridge}=require('electron');
contextBridge.exposeInMainWorld('localFiles',{
  request:(op,data)=>ipcRenderer.invoke('local:action',op,data),
  onClose:fn=>ipcRenderer.on('local:close',()=>fn())
});
