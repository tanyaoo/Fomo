'use strict';
const {shell}=require('electron');
function externalLink(url){
  if(typeof url!=='string'||/[\u0000-\u0020\u007f]/.test(url))return null;
  try {const parsed=new URL(url);return ['http:','https:','mailto:'].includes(parsed.protocol)?parsed.href:null;}
  catch{return null;}
}
function installExternalLinks(contents){
  contents.setWindowOpenHandler(({url})=>{
    const link=externalLink(url);
    if(link)shell.openExternal(link).catch(()=>{});
    return {action:'deny'};
  });
}
module.exports={externalLink,installExternalLinks};
