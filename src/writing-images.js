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
   const alt=(image.getAttribute('alt')||'').slice(0,2000),width=image.getAttribute('data-image-width');
   for(const attr of [...image.attributes])image.removeAttribute(attr.name);
   image.dataset.imageIndex=String(baseIndex+sources.length);if(alt)image.alt=alt;if(/^(?:[1-9][0-9]|100)$/.test(width||''))image.dataset.imageWidth=width;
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
export function previewWritingImage(src,origin=document.activeElement,selectedImage=null){
 if(!src)return false;
 const pictures=origin?.querySelectorAll?.('img.editor-inline-image,img.note-inline-image')||[];
 const ready=[...pictures].filter(image=>image.getAttribute('src'));
 const sources=ready.map(image=>image.getAttribute('src'));
 const index=selectedImage?ready.indexOf(selectedImage):sources.indexOf(src);
 const scroller=origin?.closest?.('.note-window-content')||origin;
 window.MemoLightbox?.open(index>=0?sources:[src],Math.max(index,0),origin,scroller);
 return true;
}

// The original image dimensions determine a justified row. This is display-only:
// no resampling, cropping or saved data mutation. Local files may load later.
export function bindImageRatio(frame,image){
 const sync=()=>{
  const width=image.naturalWidth,height=image.naturalHeight;
  if(width>0&&height>0)frame.style.setProperty('--writing-image-weight',String(width/height*1000000));
 };
 image.addEventListener('load',sync);sync();
}
