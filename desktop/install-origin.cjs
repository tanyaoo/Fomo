'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {atomicWrite}=require('./file-store.cjs');
const pad=n=>String(n).padStart(2,'0');
function localDay(value){
 const d=value instanceof Date?value:new Date(value);
 if(!Number.isFinite(d.getTime()))return '';
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
}
function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
const SOURCES=['profile-created','app-file-created','first-launch'];
async function installationOrigin({directory,executablePath=null,now=new Date(),stat=fs.stat}){
 const file=path.join(directory,'installation-origin.json');
 try{
  const saved=JSON.parse(await fs.readFile(file,'utf8'));
  if(validDate(saved.date)&&SOURCES.includes(saved.source))return {date:saved.date,source:saved.source};
 }catch{}
 const today=localDay(now),candidates=[];
 for(const [target,source] of [[directory,'profile-created'],[executablePath,'app-file-created']]){
  if(!target)continue;
  try{
   const meta=await stat(target),date=meta.birthtimeMs>0?localDay(meta.birthtimeMs):'';
   if(validDate(date)&&date>= '1990-01-01'&&date<=today)candidates.push({date,source});
  }catch{}
 }
 candidates.sort((a,b)=>a.date.localeCompare(b.date));
 const origin=candidates[0]||{date:today,source:'first-launch'};
 if(!validDate(origin.date))return null;
 try{await atomicWrite(file,JSON.stringify(origin,null,2));}catch(error){console.warn('无法保存安装日期:',error.message);}
 return origin;
}
module.exports={installationOrigin};
