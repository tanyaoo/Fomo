/* The same image viewer for the workspace, note and writing windows. */
(()=>{
'use strict';
const $=selector=>document.querySelector(selector);
const template=document.createElement('template');
template.innerHTML="<dialog id=\"lightbox\" aria-label=\"图片预览，按 Esc 关闭\"><div class=\"lightbox-bar\"><button id=\"lightboxPrev\" aria-label=\"上一张图片\" data-icon=\"back\"></button><span id=\"lightboxCount\" aria-live=\"polite\"></span><button id=\"lightboxNext\" aria-label=\"下一张图片\" data-icon=\"next\"></button><span class=\"lightbox-spacer\"></span><button id=\"lightboxZoomOut\" aria-label=\"缩小\" data-icon=\"minimize\"></button><button id=\"lightboxZoomIn\" aria-label=\"放大\" data-icon=\"plus\"></button><span id=\"lightboxScale\" title=\"相对适应窗口的缩放比例\">100%</span><button id=\"lightboxReset\" aria-label=\"适应窗口\">适应</button><button id=\"lightboxOriginal\" aria-label=\"原始尺寸\">1:1</button><button id=\"lightboxDownload\" aria-label=\"下载图片\" data-icon=\"download\"></button></div><div class=\"lightbox-stage\"><p id=\"lightboxStatus\" role=\"status\"></p><img id=\"lightboxImage\" alt=\"笔记图片预览\" draggable=\"false\"></div></dialog>";
document.body.append(template.content);
$('#lightbox').querySelectorAll('[data-icon]').forEach(button=>{button.innerHTML=window.memoIcons?.[button.dataset.icon]||'';});
let lightboxImages=[],lightboxIndex=0,lightboxZoom=1,lightboxZoomTarget=1,lightboxZoomFrame=0,lightboxOrigin=null,lightboxDrag=null;
function lightboxFit(){const image=$('#lightboxImage'),stage=$('.lightbox-stage'),availableWidth=Math.max(120,stage.clientWidth-96),availableHeight=Math.max(160,stage.clientHeight-140);return Math.min(1,availableWidth/(image.naturalWidth||1),availableHeight/(image.naturalHeight||1));}
function updateLightbox(){const total=lightboxImages.length,image=$('#lightboxImage'),stage=$('.lightbox-stage'),src=lightboxImages[lightboxIndex]||'';image.alt=`笔记图片 ${lightboxIndex+1} / ${total}`;if(image.getAttribute('src')!==src){image.hidden=true;image.src=src;}const count=$('#lightboxCount');if(count)count.textContent=total?`${lightboxIndex+1} / ${total}`:'';const status=$('#lightboxStatus');if(status&&src)status.textContent='';if(stage)stage.setAttribute('aria-busy',src?'false':'true');const ready=image.complete&&image.naturalWidth>0;image.dataset.zoom=String(lightboxZoom);if(ready){image.hidden=false;if(status)status.textContent='';if(stage)stage.setAttribute('aria-busy','false');image.style.width=(image.naturalWidth*lightboxFit()*lightboxZoom)+'px';image.style.maxWidth='none';image.style.maxHeight='none';}const scale=$('#lightboxScale');if(scale)scale.textContent=Math.round(lightboxZoom*100)+'%';const prev=$('#lightboxPrev'),next=$('#lightboxNext'),zoomOut=$('#lightboxZoomOut'),zoomIn=$('#lightboxZoomIn'),original=$('#lightboxOriginal');if(prev)prev.disabled=total<2;if(next)next.disabled=total<2;if(zoomOut)zoomOut.disabled=!ready||lightboxZoom<=0.25;if(zoomIn)zoomIn.disabled=!ready||lightboxZoom>=16;if(original)original.disabled=!ready;}
function openLightbox(images,index=0,focus=document.activeElement,scroller=document.querySelector('#memos')){if(!images?.length)return;if(!$('#lightbox').open)lightboxOrigin={focus,scroller,scroll:scroller?.scrollTop};lightboxImages=[...images];lightboxIndex=Math.max(0,Math.min(Number(index)||0,lightboxImages.length-1));lightboxZoom=lightboxZoomTarget=1;cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=0;const image=$('#lightboxImage'),src=lightboxImages[lightboxIndex]||'';if(image){image.alt=`笔记图片 ${lightboxIndex+1} / ${lightboxImages.length}`;if(image.getAttribute('src')!==src)image.src=src;}if(!$('#lightbox').open)$('#lightbox').showModal();try{updateLightbox();}catch(error){console.error(error);}$('.lightbox-stage')?.scrollTo(0,0);$('#closeLightbox')?.focus({preventScroll:true});}
function stepLightbox(delta){if(lightboxImages.length<2)return;lightboxIndex=(lightboxIndex+delta+lightboxImages.length)%lightboxImages.length;lightboxZoom=lightboxZoomTarget=1;cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=0;updateLightbox();$('.lightbox-stage').scrollTo(0,0);}
function applyLightboxZoom(value){
 const stage=$('.lightbox-stage'),before=lightboxZoom,x=stage.scrollLeft+stage.clientWidth/2,y=stage.scrollTop+stage.clientHeight/2;
 lightboxZoom=value;updateLightbox();
 stage.scrollLeft=x*(lightboxZoom/before)-stage.clientWidth/2;stage.scrollTop=y*(lightboxZoom/before)-stage.clientHeight/2;
}
function animateLightboxZoom(){
  cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=requestAnimationFrame(function step(){
    if(!$('#lightbox').open){lightboxZoomFrame=0;return;}const diff=lightboxZoomTarget-lightboxZoom;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){applyLightboxZoom(lightboxZoomTarget);lightboxZoomFrame=0;return;}
    if(Math.abs(diff)<.002){applyLightboxZoom(lightboxZoomTarget);lightboxZoomFrame=0;return;}
    applyLightboxZoom(lightboxZoom+diff*.32);
    lightboxZoomFrame=requestAnimationFrame(step);
  });
}
function setLightboxZoom(value,instant=false){
  lightboxZoomTarget=Math.max(.25,Math.min(16,value));
  if(instant||matchMedia('(prefers-reduced-motion: reduce)').matches){cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=0;applyLightboxZoom(lightboxZoomTarget);return;}
  if(!lightboxZoomFrame)animateLightboxZoom();
}
function zoomLightbox(delta){setLightboxZoom(lightboxZoomTarget+delta);}
function downloadLightbox(){const src=lightboxImages[lightboxIndex];if(!src)return;const extension=((/^data:image\/(\w+)/.exec(src)||[])[1]||'png').replace('jpeg','jpg');const link=document.createElement('a');link.href=src;link.download='writeboom-image-'+Date.now()+'.'+extension;document.body.append(link);link.click();link.remove();}
$('#lightbox').addEventListener('keydown',event=>{if(event.key==='ArrowLeft'){event.preventDefault();stepLightbox(-1);}else if(event.key==='ArrowRight'){event.preventDefault();stepLightbox(1);}else if(event.key==='+'||event.key==='='){event.preventDefault();zoomLightbox(0.25);}else if(event.key==='-'){event.preventDefault();zoomLightbox(-0.25);}else if(event.key==='0'){event.preventDefault();setLightboxZoom(1,true);}});
$('#lightboxImage').addEventListener('wheel',event=>{event.preventDefault();const factor=Math.exp(-event.deltaY*(event.deltaMode===1?0.04:0.0015));setLightboxZoom(lightboxZoomTarget*factor);},{passive:false});
$('#lightboxImage').addEventListener('load',updateLightbox);
$('#lightboxImage').addEventListener('error',()=>{$('#lightboxImage').hidden=true;$('.lightbox-stage').setAttribute('aria-busy','false');$('#lightboxStatus').textContent='图片无法加载，请切换图片或关闭后重试。';for(const id of ['lightboxZoomIn','lightboxZoomOut','lightboxOriginal'])$('#'+id).disabled=true;});
$('#lightbox').addEventListener('keydown',event=>{event.stopPropagation();});
$('#lightboxImage').addEventListener('dblclick',()=>{if(!$('#lightboxImage').naturalWidth)return;setLightboxZoom(lightboxZoom===1?1/lightboxFit():1,true);$('.lightbox-stage').scrollTo(0,0);});
$('#lightboxOriginal').onclick=()=>{setLightboxZoom(1/lightboxFit(),true);$('.lightbox-stage').scrollTo(0,0);};
const lightboxStage=$('.lightbox-stage');
const lightboxDialog=$('#lightbox'),lightboxBar=$('.lightbox-bar');
let lightboxControlsTimer;
function showLightboxControls(){clearTimeout(lightboxControlsTimer);lightboxDialog.classList.add('show-controls');}
function hideLightboxControls(){clearTimeout(lightboxControlsTimer);lightboxControlsTimer=setTimeout(()=>lightboxDialog.classList.remove('show-controls'),700);}
$('#lightboxImage').addEventListener('pointerenter',showLightboxControls);
$('#lightboxImage').addEventListener('pointerleave',hideLightboxControls);
lightboxBar.addEventListener('pointerenter',showLightboxControls);
lightboxBar.addEventListener('pointerleave',hideLightboxControls);
lightboxDialog.addEventListener('close',()=>{clearTimeout(lightboxControlsTimer);cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=0;lightboxDialog.classList.remove('show-controls');});
lightboxStage.addEventListener('pointerdown',event=>{if(event.target!==document.querySelector('#lightboxImage')||event.button!==0||!$('#lightboxImage').naturalWidth||lightboxStage.scrollWidth<=lightboxStage.clientWidth&&lightboxStage.scrollHeight<=lightboxStage.clientHeight)return;lightboxDrag={id:event.pointerId,x:event.clientX,y:event.clientY,left:lightboxStage.scrollLeft,top:lightboxStage.scrollTop};lightboxStage.setPointerCapture(event.pointerId);lightboxStage.classList.add('is-dragging');event.preventDefault();});
lightboxStage.addEventListener('pointermove',event=>{if(!lightboxDrag||event.pointerId!==lightboxDrag.id)return;lightboxStage.scrollLeft=lightboxDrag.left+lightboxDrag.x-event.clientX;lightboxStage.scrollTop=lightboxDrag.top+lightboxDrag.y-event.clientY;});
const endLightboxDrag=()=>{lightboxDrag=null;lightboxStage.classList.remove('is-dragging');};
lightboxStage.addEventListener('pointerup',endLightboxDrag);lightboxStage.addEventListener('pointercancel',endLightboxDrag);lightboxStage.addEventListener('lostpointercapture',endLightboxDrag);
$('#lightbox').addEventListener('close',()=>{endLightboxDrag();const origin=lightboxOrigin;lightboxOrigin=null;if(origin){if(origin.scroller?.isConnected)origin.scroller.scrollTop=origin.scroll;if(origin.focus?.isConnected)origin.focus.focus({preventScroll:true});}});
window.addEventListener('resize',()=>{if($('#lightbox').open)updateLightbox();});
$('#lightboxPrev').onclick=()=>stepLightbox(-1);$('#lightboxNext').onclick=()=>stepLightbox(1);$('#lightboxZoomIn').onclick=()=>zoomLightbox(0.25);$('#lightboxZoomOut').onclick=()=>zoomLightbox(-0.25);$('#lightboxReset').onclick=()=>setLightboxZoom(1,true);$('#lightboxDownload').onclick=downloadLightbox;
$('#lightbox').addEventListener('click',event=>{const stage=event.target.closest?.('.lightbox-stage');if(event.target===$('#lightbox')||(stage&&event.target===stage))$('#lightbox').close();});
window.MemoLightbox={open:openLightbox};
})();
