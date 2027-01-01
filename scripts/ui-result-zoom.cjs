'use strict';
// Re-open the same real result in narrow logical viewports. No additional model requests.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{captureStable}=require('./ui-capture.cjs');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function captureResultZoom(win,dir,prefix,targets,{width=440,height=620,zooms=[1.25,1.5,2],scroller='#dialogBody'}={}){
 const ev=s=>win.webContents.executeJavaScript(s,true),size=win.getContentSize(),zoom=win.webContents.getZoomFactor(),scroll=await ev('document.querySelector('+JSON.stringify(scroller)+')?.scrollTop||0');
 const rows=[];try{
  for(const z of zooms){
   win.setContentSize(width,height);win.webContents.setZoomFactor(z);await pause(240);
   await ev('document.querySelector('+JSON.stringify(scroller)+').scrollTop=0');
   for(const [name,selector,clickable=false] of [['top',null,false],...targets]){
    if(selector)await ev('document.querySelector('+JSON.stringify(selector)+')?.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"})');
    await pause(100);
    const report=await ev('(()=>{const d=document.querySelector("#dialog"),b=document.querySelector('+JSON.stringify(scroller)+'),target='+JSON.stringify(selector)+'?document.querySelector('+JSON.stringify(selector)+'):null,r=d.getBoundingClientRect(),box=b.getBoundingClientRect(),t=target?.getBoundingClientRect(),c=document.querySelector("#closeDialog").getBoundingClientRect(),intersects=t?t.bottom>box.top&&t.top<box.bottom&&t.right>box.left&&t.left<box.right:true,inside=t?t.top>=box.top-1&&t.bottom<=box.bottom+1&&t.left>=box.left-1&&t.right<=box.right+1:true,hit=t?[[t.left+t.width/2,t.top+t.height/2],[t.left+t.width/2,t.top+3],[t.left+t.width/2,t.bottom-3],[t.left+3,t.top+t.height/2],[t.right-3,t.top+t.height/2]].every(([x,y])=>target.contains(document.elementFromPoint(x,y))):true;return{viewport:[innerWidth,innerHeight],horizontal:b.scrollWidth<=b.clientWidth+3,dialogFit:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,closeVisible:c.width>0&&c.height>0&&c.top>=r.top-1&&c.bottom<=r.bottom+1,intersects,inside,hit,targetExists:'+(!selector?'true':'!!target')+'};})()');
    const file=prefix+'-zoom-'+z+'-'+name+'.png';rows.push({zoom:z,name,...report});
    await captureStable(win,path.join(dir,file),'document.querySelector("#dialog").open&&document.querySelector("#dialog").getBoundingClientRect().width>0');
    fs.writeFileSync(path.join(dir,prefix+'-zoom-matrix.json'),JSON.stringify(rows,null,2));
    assert.ok(report.horizontal&&report.dialogFit&&report.closeVisible&&report.targetExists&&report.intersects&&(!clickable||(report.inside&&report.hit)),file+' '+JSON.stringify(report));
   }
  }
 }finally{win.setContentSize(...size);win.webContents.setZoomFactor(zoom);await pause(200);await ev('document.querySelector('+JSON.stringify(scroller)+').scrollTop='+scroll);}
 return rows;
}
module.exports={captureResultZoom};
