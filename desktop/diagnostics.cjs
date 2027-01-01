'use strict';
const fs=require('node:fs'),path=require('node:path');
const ROLES=new Set(['main','compose','note','agent','float','unknown']);
const REASONS=new Set(['clean-exit','abnormal-exit','killed','crashed','oom','launch-failed','integrity-failure','memory-eviction']);
const PROCESSES=new Set(['Utility','GPU','Network Service','Tab','Audio Service','unknown','utility','gpu']);
const CODES=new Set(['EACCES','EPERM','ENOSPC','EIO','ENOENT','EEXIST','EBUSY','EMFILE','ETIMEDOUT','ECONNRESET','ECONNREFUSED','ENOTFOUND','ERR_UPDATER_INVALID_CHECKSUM','ERR_UPDATER_INVALID_SIGNATURE','ERR_UPDATER_WEB_INSTALLER_DISABLED','ERR_UPDATER_LATEST_VERSION_NOT_FOUND','ERR_UPDATER_CHANNEL_FILE_NOT_FOUND','EAI_AGAIN','ERR_ABORTED','ABORT_ERR','UNKNOWN']);
const LEVELS=Object.freeze({'app.start':'INFO','app.ready':'INFO','app.shutdown':'INFO','app.start-failed':'ERROR','app.uncaught':'ERROR','app.unhandled-rejection':'ERROR','renderer.gone':'ERROR','child.gone':'WARN','storage.write-failed':'ERROR','updater.check-failed':'WARN','updater.download-failed':'WARN','updater.install-failed':'ERROR','shortcut.conflict':'WARN','shortcut.action-failed':'WARN','renderer.recover':'INFO'});
const roles=new WeakMap();
function tagWindow(win,role){if(win?.webContents&&ROLES.has(role))roles.set(win.webContents,role);return win;}
function windowRole(contents){return roles.get(contents)||'unknown';}
function diagnosticsDirectory({packaged,userDirectory,localAppData=process.env.LOCALAPPDATA}){
  // Developer and test profiles must never write to the installed app's log folder.
  return packaged&&process.platform==='win32'&&typeof localAppData==='string'&&path.isAbsolute(localAppData)?path.join(localAppData,'Fomo','diagnostics'):path.join(userDirectory,'diagnostics');
}
function safeVersion(value){return typeof value==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}(?:-(?:alpha|beta|rc)(?:\.\d{1,3})?)?$/i.test(value)?value:'unknown';}
function safeCode(value){return typeof value==='string'&&CODES.has(value)?value:'UNKNOWN';}
function safeRecord(event,version,details={},time=new Date()){
  if(!Object.hasOwn(LEVELS,event))return null;
  const record={time:time.toISOString(),version:safeVersion(version),level:LEVELS[event],event};
  if(Object.hasOwn(details,'role'))record.role=ROLES.has(details.role)?details.role:'unknown';
  if(Object.hasOwn(details,'reason'))record.reason=REASONS.has(details.reason)?details.reason:'unknown';
  if(Object.hasOwn(details,'processType'))record.processType=PROCESSES.has(details.processType)?details.processType:'unknown';
  if(Object.hasOwn(details,'code'))record.code=safeCode(details.code);
  if(Number.isInteger(details.exitCode)&&details.exitCode>=-2147483648&&details.exitCode<=4294967295)record.exitCode=details.exitCode;
  if(Number.isFinite(details.durationMs)&&details.durationMs>=0&&details.durationMs<=86400000)record.durationMs=Math.round(details.durationMs);
  return record;
}
class LocalDiagnostics {
  constructor({directory,version,enabled=()=>true,maxBytes=5*1024*1024,maxAgeMs=14*86400000,now=()=>new Date(),io=fs}){this.directory=path.resolve(directory);this.version=safeVersion(version);this.enabled=enabled;this.maxBytes=maxBytes;this.maxAgeMs=maxAgeMs;this.now=now;this.io=io;}
  file(index=0){return path.join(this.directory,index?'events.'+index+'.jsonl':'events.jsonl');}
  inspect(file){try{const stat=this.io.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw Error('Unsafe diagnostic log entry');return stat;}catch(error){if(error.code==='ENOENT')return null;throw error;}}
  deleteIfPresent(file){if(this.inspect(file))this.io.unlinkSync(file);}
  prune(time){for(let i=0;i<3;i++){const file=this.file(i),stat=this.inspect(file);if(stat&&time-Math.min(stat.birthtimeMs||stat.mtimeMs,stat.mtimeMs)>this.maxAgeMs)this.io.unlinkSync(file);}}
  rotate(){this.deleteIfPresent(this.file(2));for(let i=1;i>=0;i--)if(this.inspect(this.file(i)))this.io.renameSync(this.file(i),this.file(i+1));}
  async snapshot(){
    // Never export raw file contents. Revalidate every record against the current
    // allowlist so edited or older files cannot leak arbitrary personal fields.
    const now=this.now().getTime(),records=[];
    for(let i=2;i>=0;i--){
      const file=this.file(i),stat=this.inspect(file);if(!stat)continue;
      if(stat.size>this.maxBytes)throw Error('Diagnostic file exceeds the permitted size');
      const contents=await this.io.promises.readFile(file,'utf8');if(Buffer.byteLength(contents)>this.maxBytes)throw Error('Diagnostic file exceeds the permitted size');
      let count=0;for(const line of contents.split('\n')){
        if(++count%500===0)await new Promise(resolve=>setImmediate(resolve));
        if(!line.trim())continue;
        let row;try{row=JSON.parse(line);}catch{continue;}
        if(!row||typeof row.time!=='string'||row.time.length>32)continue;
        const time=new Date(row.time),ms=time.getTime();if(!Number.isFinite(ms)||ms>now||now-ms>this.maxAgeMs)continue;
        const record=safeRecord(row.event,row.version,row,time);if(record)records.push(record);
      }
    }
    return {format:'fomo-diagnostics-v1',records};
  }
  record(event,details={}){
    try{
      if(!this.enabled())return false;
      const time=this.now(),record=safeRecord(event,this.version,details,time);if(!record)return false;
      const line=JSON.stringify(record)+'\n',bytes=Buffer.byteLength(line);if(bytes>this.maxBytes)return false;
      this.io.mkdirSync(this.directory,{recursive:true});const root=this.io.lstatSync(this.directory);if(root.isSymbolicLink()||!root.isDirectory())return false;
      this.prune(time.getTime());const stat=this.inspect(this.file());if(stat&&stat.size+bytes>this.maxBytes)this.rotate();
      this.io.appendFileSync(this.file(),line,{encoding:'utf8',mode:0o600,flush:true});return true;
    }catch{return false;} // diagnostics must never interrupt a note operation
  }
}
function attachDiagnostics(app,diagnostics,proc=process){
  const render=(_event,contents,details={})=>{if(details.reason!=='clean-exit')diagnostics.record('renderer.gone',{role:windowRole(contents),reason:details.reason,exitCode:details.exitCode});};
  const child=(_event,details={})=>{if(details.reason!=='clean-exit')diagnostics.record('child.gone',{processType:details.type,reason:details.reason,exitCode:details.exitCode});};
  // Observes fatal exceptions (including Node's default unhandled rejection path)
  // without overriding Node/Electron's default handling or resuming unsafe work.
  const fatal=(err,origin)=>diagnostics.record(origin==='unhandledRejection'?'app.unhandled-rejection':'app.uncaught',{code:err?.code});
  app.on('render-process-gone',render);app.on('child-process-gone',child);proc.on('uncaughtExceptionMonitor',fatal);
  return ()=>{app.removeListener('render-process-gone',render);app.removeListener('child-process-gone',child);proc.removeListener('uncaughtExceptionMonitor',fatal);};
}
module.exports={LocalDiagnostics,diagnosticsDirectory,safeRecord,safeCode,tagWindow,windowRole,attachDiagnostics};
