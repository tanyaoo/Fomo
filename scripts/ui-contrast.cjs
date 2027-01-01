'use strict';
// Browser-measured foreground against the actual composited surface of each
// visible suggestion row, including alpha-tinted selection backgrounds.
function referenceDateContrast(selector){
 const menu=document.querySelector(selector),parse=value=>(value.match(/[0-9.]+/g)||[]).map(Number);
 const blend=(a,b)=>{const alpha=a[3]??1;return a.slice(0,3).map((v,i)=>v*alpha+b[i]*(1-alpha));};
 const bgFor=node=>{const chain=[];for(let n=node;n;n=n.parentElement){const rgb=parse(getComputedStyle(n).backgroundColor);if(rgb.length>=3)chain.unshift(rgb);}return chain.reduce((bg,fg)=>blend(fg,bg),[255,255,255]);};
 const luminance=rgb=>rgb.slice(0,3).map(v=>{const n=v/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 return [...menu.querySelectorAll('.suggestion-date,.reference-date')].filter(e=>e.getClientRects().length).map(e=>{const bg=bgFor(e),fg=blend(parse(getComputedStyle(e).color),bg),a=luminance(fg),b=luminance(bg);return {ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),fg,bg,selected:e.closest('button')?.getAttribute('aria-selected')==='true'};});
}


function contrastProbe(selectors){return '('+((selectors)=>{const rgb=c=>(c.match(/[0-9.]+/g)||[]).map(Number),blend=(fg,bg,alpha=fg[3]??1)=>fg.slice(0,3).map((v,i)=>v*alpha+bg[i]*(1-alpha)),lum=v=>v.slice(0,3).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);return selectors.flatMap(selector=>[...document.querySelectorAll(selector)].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';}).slice(0,6).map(e=>{let parent=e,chain=[],opacity=1;while(parent){const c=getComputedStyle(parent),raw=rgb(c.backgroundColor);if(raw.length>=3)chain.unshift(raw);opacity*=Number(c.opacity)||0;parent=parent.parentElement;}const bg=chain.reduce((base,front)=>blend(front,base),[255,255,255]),style=getComputedStyle(e),svg=e.namespaceURI==='http://www.w3.org/2000/svg',color=svg?style.fill:style.color,raw=rgb(color),fg=blend(raw,bg,(raw[3]??1)*opacity*(svg?Number(style.fillOpacity):1)),a=lum(fg),b=lum(bg);return {selector,label:(e.textContent||'').slice(0,50),color,opacity,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};}));}).toString()+')('+JSON.stringify(selectors)+')';}
module.exports={referenceDateContrast,contrastProbe};
