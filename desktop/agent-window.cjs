'use strict';
const {BrowserWindow,shell,screen}=require('electron');
const {fitWindowBounds,bindWindowWorkArea}=require('./window-geometry.cjs');
const path=require('node:path');
const {trustedWindowFrame}=require('./ipc-boundary.cjs');
class AgentWindow{
 constructor(home,onClosed){this.home=home;this.onClosed=onClosed;this.win=null;this.activeId='';this.allowClose=false;this.restoreDock=false;this.crashed=false;this.pendingClose=false;this.ready=false;this.pendingActions=[];this.fresh=false;}
 get active(){return !!this.win&&!this.win.isDestroyed();}
 owns(event){return this.active&&trustedWindowFrame(event,this.win,this.home);}
 async open(id='',fresh=false){
  if(this.active){this.focus();return true;}
  this.activeId=typeof id==='string'&&id.length<=100?id:'';this.fresh=fresh===true;this.restoreDock=false;this.crashed=false;this.allowClose=false;this.pendingClose=false;this.ready=false;this.pendingActions=[];
  const geometry=fitWindowBounds(null,screen,{width:540,height:760,minWidth:360,minHeight:480});
  const w=new BrowserWindow({...geometry.bounds,minWidth:geometry.minWidth,minHeight:geometry.minHeight,show:false,title:'Fomo · Agent',backgroundColor:'#fcfbf6',autoHideMenuBar:true,icon:path.join(__dirname,'assets/icon.png'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,additionalArguments:['--fomo-standalone-agent']}});
  this.win=require('./diagnostics.cjs').tagWindow(w,'agent');bindWindowWorkArea(w,screen,{minWidth:360,minHeight:480});w.webContents.setWindowOpenHandler(({url})=>{if(/^https?:\/\//.test(url))shell.openExternal(url).catch(()=>{});return {action:'deny'};});w.webContents.on('will-navigate',(event,url)=>{if(url!==this.home)event.preventDefault();});w.webContents.on('will-attach-webview',event=>event.preventDefault());
  w.on('close',e=>{if(this.allowClose)return;if(!this.ready){this.allowClose=true;return;}e.preventDefault();this.requestClose();});
  w.on('closed',()=>{if(this.win!==w)return;this.win=null;this.pendingClose=false;this.onClosed?.({sessionId:this.activeId,dock:this.restoreDock,crashed:this.crashed});});
  require('./renderer-recovery.cjs').closeCrashedChild(w,{before:()=>{this.allowClose=true;this.crashed=true;}});
  try{await w.loadURL(this.home);if(w.isDestroyed())return false;const timeout=setTimeout(()=>{if(this.win===w&&!this.ready){this.allowClose=true;w.destroy();}},10000);timeout.unref();return true;}catch(e){if(!w.isDestroyed()){this.allowClose=true;w.destroy();}throw e;}
 }
 focus(action){if(!this.active)return false;if(this.win.isMinimized())this.win.restore();this.win.show();this.win.focus();if(action){if(this.ready)this.win.webContents.send('agent:action',action);else if(this.pendingActions.length<20)this.pendingActions.push(action);}return true;}
 readySession(){this.ready=true;this.win.show();return {sessionId:this.activeId,fresh:this.fresh,actions:this.pendingActions.splice(0)};}
 requestClose(){if(!this.active)return false;if(!this.ready){this.allowClose=true;this.win.destroy();return true;}if(!this.pendingClose){this.pendingClose=true;this.win.webContents.send('agent:prepare-close');}return true;}
 finish(allow,id,dock=false){if(!this.active)return false;this.pendingClose=false;if(!allow)return false;this.activeId=typeof id==='string'&&id.length<=100?id:'';this.restoreDock=dock===true;this.allowClose=true;this.win.destroy();return true;}
}
module.exports={AgentWindow};
