'use strict';
const {dialog,clipboard}=require('electron');
const {atomicWrite}=require('./file-store.cjs');
async function exportMarkdown(window,payload){
 if(!payload||typeof payload.content!=='string'||payload.content.length>48000000||typeof payload.name!=='string')throw Error('Markdown 导出内容无效');
 const name=payload.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'').trim().slice(0,80)||'文稿';
 const result=await dialog.showSaveDialog(window,{title:'导出当前文稿',defaultPath:name+'.md',filters:[{name:'Markdown',extensions:['md']}],properties:['showOverwriteConfirmation','dontAddToRecent']});
 if(result.canceled||!result.filePath)return false;
 await atomicWrite(result.filePath,payload.content);return true;
}
function copyText(value){if(typeof value!=='string'||value.length>1000000)throw Error('复制内容过长');clipboard.writeText(value);return true;}
module.exports={exportMarkdown,copyText};
