'use strict';
// Renderer health is independent from userData and the native BrowserWindow.
// Every crash invalidates asynchronous close/update approvals from the previous
// renderer. A reload takes explicit user consent; a second crash never loops.
class RendererRecovery {
  constructor({prompt,reload,onFailed=()=>{},onRecovered=()=>{},onDeferred=()=>{},onError=()=>{},isClosing=()=>false}){
    Object.assign(this,{prompt,reload,onFailed,onRecovered,onDeferred,onError,isClosing});this.generation=0;this.unavailable=false;this.pending=null;
  }
  current(generation){return !this.unavailable&&this.generation===generation;}
  gone(details={}){
    if(details.reason==='clean-exit'||this.isClosing())return false;
    this.generation++;this.unavailable=true;
    try{this.onFailed();}catch(error){try{this.onError(error);}catch{}}
    void this.request();return true;
  }
  request(){
    if(!this.unavailable||this.isClosing())return Promise.resolve(false);
    if(this.pending)return this.pending;
    const generation=this.generation;
    const task=Promise.resolve().then(async()=>{
      if(!await this.prompt()){if(this.generation===generation)this.onDeferred();return false;}
      if(this.generation!==generation||this.isClosing())return false;
      await this.reload();
      if(this.generation!==generation||this.isClosing())return false;
      this.unavailable=false;
      try{await this.onRecovered();}catch(error){this.unavailable=true;throw error;}
      return this.current(generation);
    }).catch(error=>{if(this.generation===generation&&!this.isClosing())try{this.onError(error);}catch{}return false;}).finally(()=>{if(this.pending===task)this.pending=null;});
    this.pending=task;return task;
  }
}
// Child windows cannot acknowledge renderer-driven save/close once their
// renderer has died. Close only that native window; persisted drafts stay in
// FileStore and the normal reopen path restores them. Never invoke discard.
function closeCrashedChild(win,{before=()=>{},notify=()=>{}}={}){
  const onGone=(_event,details={})=>{
    if(details.reason==='clean-exit'||win.isDestroyed())return;
    try{before();}catch{}
    try{if(!win.isDestroyed())win.destroy();}catch{}
    if(win.isDestroyed())try{notify();}catch{}
  };
  win.webContents.on('render-process-gone',onGone);return onGone;
}
// Never resume application logic after an exception escaped the main process.
// Do not write emergency user content from a potentially inconsistent process.
function installFatalExit(proc,{notice,exit,onRejection=()=>{}}){
  let exiting=false;
  const fatal=()=>{if(exiting){exit(1);return;}exiting=true;try{notice();}catch{}finally{exit(1);}};
  const rejected=error=>{try{onRejection(error);}catch{}fatal();};
  proc.prependListener('uncaughtException',fatal);proc.prependListener('unhandledRejection',rejected);
  return ()=>{proc.removeListener('uncaughtException',fatal);proc.removeListener('unhandledRejection',rejected);};
}
module.exports={RendererRecovery,closeCrashedChild,installFatalExit};
