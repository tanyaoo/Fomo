'use strict';
const clamp=(value,min,max)=>Math.min(Math.max(value,min),max);
const validCoordinate=value=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<10000000;
function dimension(value,fallback){const n=Number(value);return Number.isFinite(n)&&n>0?Math.max(1,Math.min(32768,Math.round(n))):fallback;}
function workArea(display){const a=display?.workArea;if(!a||!['x','y','width','height'].every(k=>Number.isFinite(a[k]))||a.width<=0||a.height<=0)throw Error('Invalid display work area');return a;}
function fitWindowBounds(saved,screen,{width=1208,height=900,minWidth=400,minHeight=600,center=false}={}){
  saved=saved||{};const positioned=validCoordinate(saved.x)&&validCoordinate(saved.y);
  const desired={width:dimension(saved.width,width),height:dimension(saved.height,height)};
  const display=positioned?screen.getDisplayMatching({x:Math.round(saved.x),y:Math.round(saved.y),...desired}):screen.getPrimaryDisplay();const area=workArea(display);
  const minimum={width:Math.min(minWidth,area.width),height:Math.min(minHeight,area.height)};
  const bounds={width:clamp(desired.width,minimum.width,area.width),height:clamp(desired.height,minimum.height,area.height)};
  if(positioned){bounds.x=clamp(Math.round(saved.x),area.x,area.x+area.width-bounds.width);bounds.y=clamp(Math.round(saved.y),area.y,area.y+area.height-bounds.height);}
  else if(center){bounds.x=area.x+Math.round((area.width-bounds.width)/2);bounds.y=area.y+Math.round((area.height-bounds.height)/2);}
  return {bounds,minWidth:minimum.width,minHeight:minimum.height,area,displayId:display.id};
}
function sameRect(a,b){return ['x','y','width','height'].every(key=>a[key]===b[key]);}
// Do not constrain ordinary drag/snap gestures. Recompute a monitor's effective
// minimum when moving, and clamp a normal window only after display topology or
// work-area changes, or restoring a minimized window.
function bindWindowWorkArea(win,screen,options={}){
  let timer=null,needsFit=false,disposed=false;
  const areaKey=r=>[r.area.x,r.area.y,r.area.width,r.area.height].join(':');
  let last=fitWindowBounds(win.getNormalBounds?.()||win.getBounds(),screen,options);
  function reconcile(){timer=null;if(disposed||win.isDestroyed())return;
    const normal=win.getNormalBounds?.()||win.getBounds(),next=fitWindowBounds(normal,screen,options),minimum=win.getMinimumSize(),changed=areaKey(last)!==areaKey(next);
    if((changed||needsFit)&&(minimum[0]!==next.minWidth||minimum[1]!==next.minHeight))win.setMinimumSize(next.minWidth,next.minHeight);
    last=next;const special=win.isMaximized()||win.isMinimized()||win.isFullScreen();
    if(needsFit&&!special){needsFit=false;if(!sameRect(win.getBounds(),next.bounds))win.setBounds(next.bounds);}
  }
  function schedule(fit){if(disposed)return;needsFit=needsFit||fit;clearTimeout(timer);timer=setTimeout(()=>{try{reconcile();}catch{}},100);timer.unref?.();}
  const moved=()=>schedule(false),restored=()=>schedule(needsFit),removed=()=>schedule(true),changed=(_event,display,metrics)=>{if(Array.isArray(metrics)&&!metrics.some(x=>['bounds','workArea','scaleFactor','rotation'].includes(x)))return;try{const current=fitWindowBounds(win.getNormalBounds?.()||win.getBounds(),screen,options);if(display?.id!==undefined&&last.displayId!==display.id&&current.displayId!==display.id&&areaKey(last)===areaKey(current))return;}catch{}schedule(true);};
  function dispose(){if(disposed)return;disposed=true;clearTimeout(timer);win.removeListener('move',moved);win.removeListener('restore',restored);screen.removeListener('display-removed',removed);screen.removeListener('display-metrics-changed',changed);}
  win.on('move',moved);win.on('restore',restored);win.once('closed',dispose);screen.on('display-removed',removed);screen.on('display-metrics-changed',changed);return dispose;
}
module.exports={fitWindowBounds,bindWindowWorkArea};
