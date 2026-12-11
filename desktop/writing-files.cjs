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
function writeClipboard(payload){
 if(!payload||typeof payload!=='object')throw Error('剪贴板内容无效');
 const text=payload.text,html=payload.html;
 if(typeof text!=='string'||text.length>1000000)throw Error('剪贴板文本无效');
 if(html!==undefined&&(typeof html!=='string'||html.length>1000000))throw Error('剪贴板 HTML 无效');
 if(html===undefined)clipboard.writeText(text);else clipboard.write({text,html});
 return true;
}
function readClipboardText(){const value=clipboard.readText();if(typeof value!=='string'||value.length>1000000)throw Error('剪贴板内容过长或为空');return value;}
module.exports={exportMarkdown,copyText,writeClipboard,readClipboardText};
