/* Shared emphasis palette. Only trusted, predefined theme IDs are accepted. */
(()=>{
'use strict';
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex=channels=>'#'+channels.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>hex(rgb(a).map((v,i)=>v*(1-t)+rgb(b)[i]*t));
const luminance=color=>rgb(color).map(v=>{const n=v/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const l1=luminance(a),l2=luminance(b);return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);};
const ink=(color,threshold)=>contrast(color,'#ffffff')>=threshold?'#ffffff':contrast(color,'#191817')>=threshold?'#191817':'#000000';
function readable(color,surface,light,minimum=4.5){
 for(let i=0;i<21;i++){const next=mix(color,light?'#000000':'#ffffff',i*.04);if(contrast(next,surface)>=minimum)return next;}
 return light?'#292723':'#e9e6e0';
}
function palette(id){
 const themes=window.MemoCore?.ACCENT_THEMES||[{id:'green',light:'#72B98E',dark:'#A2D9B6'}];
 return themes.find(theme=>theme.id===id)||themes[0];
}
function apply(id){
 const theme=palette(id),body=document.body;if(!body)return;
 // Both light and dark values live on the same window; switching appearance
 // needs no new write, and the neutral reading colors are independent.
 for(const [mode,color,surface] of [['light',theme.light,'#e9e6e0'],['dark',theme.dark,'#343532']]){
  const isLight=mode==='light',buttonInk=ink(color,4.5);
  const hover=mix(color,buttonInk==='#ffffff'?'#000000':'#ffffff',.10);
  const paper=isLight?'#fffefa':'#202120';
  const soft=mix(paper,color,isLight?.18:.17),softHover=mix(paper,color,isLight?.28:.26);
  const tagInk=readable(color,soft,isLight),tagFill=mix(paper,color,isLight?.12:.14),tagHover=mix(paper,color,isLight?.29:.27);
  const values={color,ink:buttonInk,'icon-ink':ink(color,3),text:readable(color,surface,isLight),hover,soft,'soft-hover':softHover,'tag-ink':tagInk,'tag-hover-ink':readable(color,softHover,isLight),'tag-fill':tagFill,'tag-base-ink':readable(color,tagFill,isLight),'tag-hover-fill':tagHover,'tag-hover-text':readable(color,tagHover,isLight),glyph:readable(color,paper,isLight,3)};
  for(const [key,value] of Object.entries(values))body.style.setProperty('--accent-'+mode+'-'+key,value);
 }
 body.dataset.accentTheme=theme.id;
}
window.MemoAccent={apply,palette,contrast};
})();
