// Inert clipboard HTML + bounded image import. Never treat foreign image
// indexes as references to the current document.
const MIME=/^image\/(png|jpeg|webp|gif)$/i;
const DATA=/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MB=1024*1024;
export const imageBytes=value=>typeof value==='string'&&DATA.test(value)?Math.floor(value.slice(value.indexOf(',')+1).length*3/4)-(value.endsWith('==')?2:value.endsWith('=')?1:0):0;
function fileData(file){return new Promise((resolve,reject)=>{if(!file||!MIME.test(file.type)||file.size>8*MB){reject(Error('不支持的图片'));return;}const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reader.onabort=reject;reader.readAsDataURL(file);});}
async function checked(value,max){if(!DATA.test(value||'')||imageBytes(value)>max)throw Error('图片格式或大小不符合要求');const image=new Image();image.src=value;await image.decode();return value;}
export function hasClipboardImages(html,files,text){return /<img\b/i.test(html)||files.length>0&&!!(html||text.trim());}
export async function prepareClipboardImages({html,text,files,fetchImage,baseIndex,available=32*MB,perImage=8*MB,tables=true}){
 const template=document.createElement('template');
 template.innerHTML=html||'';
 template.content.querySelectorAll('script,style,iframe,object,svg,math,template,form').forEach(node=>node.remove());
 if(!html){for(const line of text.replace(/\r\n?/g,'\n').split('\n')){const p=document.createElement('p');p.textContent=line;template.content.append(p);}}
 // A foreign figure's caption is a block, not a free text node between
 // whitespace-indented wrappers. Retain that block boundary in sanitized HTML.
 for(const caption of template.content.querySelectorAll('figcaption')){
  const p=document.createElement('p');p.append(...caption.childNodes);caption.replaceWith(p);
 }
 const candidates=[...template.content.querySelectorAll('img')];
 const unused=[...files];let failed=0,notionMissing=0;
 const pending=candidates.map(image=>({image,source:(image.getAttribute('src')||image.getAttribute('data-src')||'').trim(),file:null}));
 for(const item of pending)if(/^data:image\//i.test(item.source))item.source=item.source.replace(/\s/g,'');
 const needsFile=pending.filter(item=>!DATA.test(item.source));
 if(needsFile.length===unused.length)needsFile.forEach((item,i)=>item.file=unused[i]);
 if(!candidates.length){for(const file of unused){const p=document.createElement('p'),image=document.createElement('img');p.append(image);template.content.append(p);pending.push({image,source:'',file});}}
 const sources=[];
 for(const {image,source,file} of pending){
  try{
   if(sources.length>=32||available<=0)throw Error('图片数量或大小超限');
   let src;
   if(DATA.test(source))src=source;
   else if(file){try{src=await fileData(file);}catch(error){if(/^https?:\/\//i.test(source)&&fetchImage)src=await fetchImage(source);else throw error;}}
   else if(/^https?:\/\//i.test(source)&&fetchImage)src=await fetchImage(source);
   else throw Error('剪贴板未提供图片内容');
   const data=await checked(src,Math.min(available,perImage));available-=imageBytes(data);
   const alt=(image.getAttribute('alt')||'').slice(0,2000);
   for(const attr of [...image.attributes])image.removeAttribute(attr.name);
   image.dataset.imageIndex=String(baseIndex+sources.length);if(alt)image.alt=alt;
   sources.push(data.replace(/^data:image\/(PNG|JPEG|WEBP|GIF);/i,m=>m.toLowerCase()));
  }catch{
   failed++;
   if(/^attachment:/i.test(source)){
    // Notion copies an internal attachment reference, not an image or public URL.
    // Never invent a URL, extract credentials, or silently lose its position.
    notionMissing++;image.replaceWith(document.createTextNode('[图片待补]'));
   }else{
    let parent=image.parentElement;image.remove();
    // Remove wrappers that were emptied solely by a failed image, not intentional blank paragraphs.
    while(parent&&/^(P|DIV|FIGURE|SPAN|A)$/.test(parent.tagName)&&!parent.textContent.trim()&&!parent.querySelector('img,hr,table,pre,ul,ol')){const next=parent.parentElement;parent.remove();parent=next;}
   }
  }
 }
 // Avoid importing any clipboard-provided indexes outside of the validated list.
 const clean=window.MemoMarkup.clean(template.innerHTML,{images:true,tables});
 return {html:clean,sources,failed,notionMissing};
}
let viewer=null;
export function previewWritingImage(src,origin=document.activeElement){
 if(!src)return false;
 if(!viewer){
  const dialog=document.createElement('dialog');dialog.className='writing-image-preview';dialog.setAttribute('aria-label','图片预览');
  dialog.innerHTML='<div class="writing-image-preview-stage"><img alt="图片预览"></div><div class="writing-image-preview-controls"><button type="button" data-zoom="-1" aria-label="缩小">−</button><button type="button" data-fit aria-label="适应窗口">适应窗口</button><button type="button" data-zoom="1" aria-label="放大">+</button><button type="button" data-actual aria-label="原始大小">100%</button><button type="button" data-close aria-label="关闭预览">×</button></div>';
  document.body.append(dialog);
  const img=dialog.querySelector('img'),stage=dialog.querySelector('.writing-image-preview-stage');let scale=1,restoring=null;
  const fit=()=>Math.min(1,Math.max(80,stage.clientWidth-48)/(img.naturalWidth||1),Math.max(80,stage.clientHeight-48)/(img.naturalHeight||1));
  const render=()=>{if(img.naturalWidth)img.style.width=Math.round(img.naturalWidth*fit()*scale)+'px';};
  const zoom=value=>{scale=Math.min(16,Math.max(.25,value));render();};
  img.onload=()=>{zoom(1);stage.scrollTo(0,0);};
  img.onerror=()=>{img.removeAttribute('src');img.alt='图片无法加载';};
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.querySelector('[data-fit]').onclick=()=>{zoom(1);stage.scrollTo(0,0);};
  dialog.querySelector('[data-actual]').onclick=()=>zoom(1/fit());
  dialog.querySelectorAll('[data-zoom]').forEach(button=>button.onclick=()=>zoom(scale*Math.pow(1.25,Number(button.dataset.zoom))));
  stage.addEventListener('wheel',event=>{event.preventDefault();zoom(scale*Math.exp(-event.deltaY*.0015));},{passive:false});
  img.ondblclick=()=>zoom(scale===1?1/fit():1);
  stage.onclick=event=>{if(event.target===stage)dialog.close();};
  dialog.addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='+'||event.key==='='){event.preventDefault();zoom(scale*1.25);}else if(event.key==='-'){event.preventDefault();zoom(scale/1.25);}else if(event.key==='0'){event.preventDefault();zoom(1);}});
  dialog.addEventListener('close',()=>{img.removeAttribute('src');if(restoring?.isConnected)restoring.focus({preventScroll:true});restoring=null;});
  window.addEventListener('resize',()=>{if(dialog.open)render();});
  viewer={show(value,focus){restoring=focus;img.alt='图片预览';img.src=value;scale=1;if(!dialog.open)dialog.showModal();render();dialog.querySelector('[data-close]').focus({preventScroll:true});}};
 }
 viewer.show(src,origin);return true;
}
