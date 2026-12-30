// Personal reaction keys remain safe, portable ASCII in markup, while arbitrary
// Unicode emoji from Fomo's existing catalog are supported.
export const commonReactions=Object.freeze({like:'👍',heart:'❤️',idea:'💡',done:'✅',question:'❓',star:'⭐',fire:'🔥',note:'📝'});
const encoded=/^emoji-(?:[a-f0-9]{1,6})(?:-[a-f0-9]{1,6}){0,15}$/;
const safeEmoji=/^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[\u200D\uFE0F\uFE0E\u20E3\u{E0020}-\u{E007F}0-9#*])+$/u;
const emojiPart=/(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3)/u;
export function reactionSymbol(key){
 if(Object.hasOwn(commonReactions,key))return commonReactions[key];
 if(typeof key!=='string'||!encoded.test(key))return '';
 try{const value=String.fromCodePoint(...key.slice(6).split('-').map(x=>parseInt(x,16)));return safeEmoji.test(value)&&emojiPart.test(value)?value:'';}catch{return '';}
}
export const validReaction=key=>!!reactionSymbol(key);
export function reactionKey(value){
 const named=Object.keys(commonReactions).find(k=>commonReactions[k]===value);if(named)return named;
 if(typeof value!=='string'||!safeEmoji.test(value)||!emojiPart.test(value))return '';
 const key='emoji-'+Array.from(value).map(c=>c.codePointAt(0).toString(16)).join('-');return validReaction(key)?key:'';
}
export function reactionValues(first,values){
 const input=Array.isArray(values)?values:typeof values==='string'?values.split(','):[];
 return [...new Set([first,...input].filter(validReaction))].slice(0,8);
}

let catalogRequest;
function loadCatalog(){
 if(window.FomoEmojiList)return Promise.resolve(window.FomoEmojiList);
 if(catalogRequest)return catalogRequest;
 catalogRequest=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='emoji-list.js';script.onload=()=>resolve(window.FomoEmojiList||[]);script.onerror=()=>{catalogRequest=null;script.remove();reject(Error('表情目录无法加载'));};document.head.append(script);});
 return catalogRequest;
}
const categories={'Smileys & Emotion':'笑脸与情绪','People & Body':'人物','Animals & Nature':'动物自然','Food & Drink':'食物饮料','Travel & Places':'旅行地点','Activities':'活动','Objects':'物品','Symbols':'符号','Flags':'旗帜'};
const aliases={'赞':'thumbs up','爱':'heart','心':'heart','笑':'smil','哭':'cry','火':'fire','书':'book','笔':'pen','灯':'light bulb','灵感':'light bulb','猫':'cat','狗':'dog','绿':'green','一百':'hundred points','100':'hundred points','勾':'check mark','问号':'question mark','星星':'star'};
let activePicker;
export function openReactionPicker({anchor,onPick,onClose}={}){
 activePicker?.();
 const panel=document.createElement('div');panel.className='writing-emoji-picker';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','选择表情回应');
 const search=document.createElement('input');search.type='search';search.placeholder='搜索表情';search.setAttribute('aria-label','搜索表情');
 const tabs=document.createElement('select');tabs.setAttribute('aria-label','表情分类');
 for(const [key,label]of [['all','全部表情'],...Object.entries(categories)]){const option=document.createElement('option');option.value=key;option.textContent=label;tabs.append(option);}
 const grid=document.createElement('div');grid.className='writing-emoji-results';grid.setAttribute('role','group');grid.setAttribute('aria-label','表情结果');
 const footer=document.createElement('button');footer.type='button';footer.className='writing-emoji-more';footer.textContent='加载更多';footer.hidden=true;panel.append(search,tabs,grid,footer);
 let catalog=Object.entries(commonReactions).map(([key,emoji])=>({emoji,name:key,category:'Smileys & Emotion'})),limit=96;
 function close(){if(activePicker!==close)return;activePicker=null;window.removeEventListener('resize',place);document.removeEventListener('scroll',onScroll,true);document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',keyboard,true);panel.remove();onClose?.();}
 activePicker=close;
 function place(){if(anchor instanceof Element&&!anchor.isConnected){close();return;}const rect=typeof anchor==='function'?anchor():anchor?.getBoundingClientRect?.()||anchor;if(!rect)return;const box=panel.getBoundingClientRect(),left=Math.max(8,Math.min(rect.left,innerWidth-box.width-8)),below=rect.bottom+6,above=rect.top-box.height-6;panel.style.left=left+'px';panel.style.top=Math.max(8,below+box.height<=innerHeight-8?below:above)+'px';}
 function render(){if(!panel.isConnected)return;const raw=search.value.trim(),query=(aliases[raw]||raw).toLowerCase();const results=catalog.filter(item=>(tabs.value==='all'||item.category===tabs.value)&&(!query||item.emoji.includes(raw)||item.name.toLowerCase().includes(query)));grid.replaceChildren();if(!results.length){const p=document.createElement('p');p.textContent='没有找到表情';grid.append(p);}
  for(const item of results.slice(0,limit)){const key=reactionKey(item.emoji);if(!key)continue;const button=document.createElement('button');button.type='button';button.textContent=item.emoji;button.title=item.name;button.setAttribute('aria-label',item.name+' '+item.emoji);button.onclick=()=>{onPick(key);close();};grid.append(button);}
  footer.hidden=results.length<=limit;place();}
 search.oninput=()=>{limit=96;grid.scrollTop=0;render();};tabs.onchange=()=>{limit=96;grid.scrollTop=0;render();};footer.onclick=()=>{limit+=96;const top=grid.scrollTop;render();grid.scrollTop=top;};
 const outside=event=>{if(!panel.contains(event.target))close();};
 const onScroll=event=>{if(!panel.contains(event.target)){if(anchor instanceof Element)requestAnimationFrame(()=>{if(panel.isConnected)place();});else close();}};
 const keyboard=event=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopImmediatePropagation();close();}};
 document.body.append(panel);window.addEventListener('resize',place);document.addEventListener('scroll',onScroll,true);document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',keyboard,true);render();search.focus({preventScroll:true});
 loadCatalog().then(list=>{if(panel.isConnected){catalog=list;render();}}).catch(()=>{});return close;
}
