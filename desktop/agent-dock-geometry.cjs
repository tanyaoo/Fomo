'use strict';
const {fitWindowBounds}=require('./window-geometry.cjs');
const active=new WeakMap();
function normal(win){return !win.isMaximized()&&!win.isFullScreen()&&!win.isMinimized();}
function same(a,b){return ['x','y','width','height'].every(k=>a[k]===b[k]);}
function originalDockBounds(win){return active.get(win)?.original||win.getNormalBounds();}
function dockGeometry(win,screen,open,cssExtra){
 if(typeof open!=='boolean'||!Number.isFinite(cssExtra)||cssExtra<0||cssExtra>536)throw Error('无效的 AI 停靠尺寸');
 if(win.isDestroyed())return false;
 const zoom=win.webContents.getZoomFactor(),content=()=>Math.round(win.getContentBounds().width/zoom);
 let state=active.get(win);
 const restore=()=>{
  if(win.isDestroyed()||!state||active.get(win)!==state||state.open||!normal(win))return;
  const min=win.getMinimumSize(),display=screen.getDisplayMatching(state.original),sameArea=display.id===state.displayId&&same(display.workArea,state.area),target=sameArea?state.original:fitWindowBounds(state.original,screen,{minWidth:min[0],minHeight:min[1]}).bounds;
  active.delete(win);for(const event of ['unmaximize','restore','leave-full-screen'])win.removeListener(event,restore);
  if(!same(win.getBounds(),target))win.setBounds(target,false);
 };
 if(!open){
  if(!state)return {cssWidth:content(),expanded:false};
  state.open=false;state.restore();return {cssWidth:content(),expanded:false};
 }
 if(state){state.open=true;return {cssWidth:content(),expanded:state.expanded};}
 if(!normal(win))return {cssWidth:content(),expanded:false};
 const original=win.getBounds(),display=screen.getDisplayMatching(original),area=display.workArea,extra=Math.ceil(cssExtra*zoom),width=Math.min(area.width,original.width+extra);
 state={original,area,displayId:display.id,open:true,expanded:width>original.width,restore};active.set(win,state);
 for(const event of ['unmaximize','restore','leave-full-screen'])win.on(event,restore);
 if(state.expanded){
  const x=Math.max(area.x,Math.min(original.x,area.x+area.width-width));
  win.setBounds({...original,x,width},false);
 }
 return {cssWidth:content(),expanded:state.expanded};
}
module.exports={dockGeometry,originalDockBounds};
