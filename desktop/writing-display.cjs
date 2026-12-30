'use strict';
const fs=require('node:fs/promises');
const {atomicWrite}=require('./file-store.cjs');
const {normalizeWritingDisplay}=require('./writing-display-values.cjs');
function createWritingDisplay(file,notify){
 let tail=Promise.resolve();
 async function read(){try{return normalizeWritingDisplay(JSON.parse(await fs.readFile(file,'utf8')))}catch(e){if(e.code==='ENOENT')return null;throw e;}}
 function serialize(work){const task=tail.then(work);tail=task.catch(()=>{});return task;}
 return {
  get:legacy=>serialize(async()=>{const current=await read();if(current)return current;if(legacy==null)return null;const next=normalizeWritingDisplay(legacy);await atomicWrite(file,JSON.stringify(next));notify(next);return next;}),
  update:patch=>serialize(async()=>{if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('无效文稿排版设置');const current=await read(),next=normalizeWritingDisplay({...current,...patch});await atomicWrite(file,JSON.stringify(next));notify(next);return next;})
 };
}
module.exports={createWritingDisplay};
