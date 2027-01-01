'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {dockGeometry,originalDockBounds}=require('../desktop/agent-dock-geometry.cjs');
const screen={getDisplayMatching:()=>({id:1,workArea:{x:0,y:0,width:2000,height:1000}})};
class Window extends EventEmitter{
 constructor(){super();this.bounds={x:300,y:60,width:900,height:800};this.max=false;this.webContents={getZoomFactor:()=>1};this.writes=[];}
 getBounds(){return {...this.bounds};} getNormalBounds(){return this.getBounds();} getContentBounds(){return this.getBounds();}
 getMinimumSize(){return [400,600];} isDestroyed(){return false;} isMaximized(){return this.max;} isFullScreen(){return false;} isMinimized(){return false;}
 setBounds(b,animate){assert.equal(animate,false);this.bounds={...b};this.writes.push(b);}
}
test('dock is idempotent; exact original survives user drag and repeated toggles',()=>{
 const w=new Window(),original=w.getBounds();
 for(let i=0;i<5;i++){dockGeometry(w,screen,true,400);dockGeometry(w,screen,true,400);assert.equal(w.bounds.width,1300);assert.deepEqual(originalDockBounds(w),original);w.bounds.x+=7;w.bounds.width-=21;dockGeometry(w,screen,false,0);assert.deepEqual(w.getBounds(),original);assert.equal(w.listenerCount('unmaximize'),0);}
 assert.equal(w.writes.length,10);w.bounds.x=111;w.emit('unmaximize');assert.equal(w.bounds.x,111);
});
test('close while maximized preserves the user maximize state and restores on unmaximize',()=>{
 const w=new Window(),original=w.getBounds();dockGeometry(w,screen,true,400);w.max=true;dockGeometry(w,screen,false,0);assert.equal(w.max,true);w.max=false;w.emit('unmaximize');assert.deepEqual(w.getBounds(),original);assert.equal(w.listenerCount('unmaximize'),0);
});
