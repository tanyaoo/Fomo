// Original, deliberately light 16-unit chrome glyphs. Shared by short and long writing windows.
const writingHeaderPaths={
  more:'<g class="writing-chrome-fill"><circle cx="3.5" cy="8" r=".85"/><circle cx="8" cy="8" r=".85"/><circle cx="12.5" cy="8" r=".85"/></g>',
  save:'<path d="M3.5 2.5h7l2 2v8.2a.8.8 0 0 1-.8.8H4.3a.8.8 0 0 1-.8-.8V2.5Z"/><path d="M5.6 2.5v3.4h4.8V2.8M5.7 13.5v-4h4.6v4"/>',
  read:'<path d="M1.6 8S4.2 4.1 8 4.1s6.4 3.9 6.4 3.9-2.6 3.9-6.4 3.9S1.6 8 1.6 8Z"/><circle cx="8" cy="8" r="1.65"/>',
  edit:'<path d="m3 10.4 7.5-7.5 2.6 2.6-7.5 7.5-3.2.6.6-3.2ZM9.2 4.2l2.6 2.6"/>',
  compactWriting:'<path d="m3.1 12.9 4.1-4.1M7.2 12V8.8H4M12.9 3.1 8.8 7.2M8.8 4v3.2H12"/>',
  expandWriting:'<path d="m3 13 4.5-4.5M3 9.5V13h3.5M13 3 8.5 7.5M9.5 3H13v3.5"/>',
  plus:'<path d="M3 8h10M8 3v10"/>',
  pin:'<path d="M5 2.8h6l-.6 4 1.4 1.6v1H4.2v-1l1.4-1.6ZM8 9.4v4"/>',
  window:'<rect x="2.7" y="3.3" width="10.6" height="9.4" rx="1"/><path d="M2.8 6h10.4"/>',
  minimize:'<path d="M3 8h10"/>',
  maximize:'<rect x="3.4" y="3.4" width="9.2" height="9.2" rx=".8"/>',
  restoreWindow:'<path d="M6 3.2h6.8V10M3.2 6h7v6.8h-7z"/>',
  close:'<path d="m4 4 8 8M12 4l-8 8"/>'
};
export function writingHeaderIcon(name){
 const content=writingHeaderPaths[name];
 return content?`<svg class="writing-chrome-icon" data-chrome-icon="${name}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.32" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${content}</svg>`:window.memoIcons[name]||'';
}
export const writingSaveIcon=writingHeaderIcon('save');

export function installWritingWindowControls(bridge,expansion){
  if(!bridge?.windowAction)return;
  const close=document.querySelector('#closeCompose,#closeNote');
  if(!close)return;
  close.parentElement.classList.add('writing-header-actions');
  document.querySelector('.send-wrap,#noteSaveActions')?.classList.add('writing-save-actions');
  document.querySelector('#send,#saveNote')?.classList.add('writing-save-button');
  document.querySelector('#writingMode,#noteWritingMode')?.classList.add('writing-mode-button');
  document.querySelector('#writingSaveStatus,#noteSaveStatus')?.classList.add('writing-save-status');
  close.classList.add('writing-close-button');
  const saveButton=document.querySelector('#send,#saveNote'),originalSaveIcon=saveButton.innerHTML;

  const minimize=document.createElement('button'),maximize=document.createElement('button');
  const full=document.createElement('button'),compactMinimize=document.createElement('button'),compactMaximize=document.createElement('button');
  full.dataset.writingAction='fullscreen';
  for(const button of [compactMinimize,compactMaximize]){button.type='button';button.className='writing-compact-window-action';}
  compactMinimize.textContent='最小化窗口';compactMinimize.onclick=()=>{document.querySelector('.writing-window-tools').open=false;run('minimize');};
  compactMaximize.onclick=()=>{document.querySelector('.writing-window-tools').open=false;run('maximize');};
  let state={};
  function label(button,title,icon){
    button.type='button';button.title=title;button.setAttribute('aria-label',title);
    const glyph=writingHeaderIcon(icon);if(button.innerHTML!==glyph)button.innerHTML=glyph;
  }
  function update(next){
    state=next;document.body.classList.toggle('writing-fullscreen',!!state.fullscreen);
    const restore=state.maximized||state.fullscreen;
    label(maximize,restore?'还原窗口':'最大化窗口',restore?'restoreWindow':'maximize');compactMaximize.textContent=restore?'还原窗口':'最大化窗口';
    full.textContent=state.fullscreen?'退出全屏':'全屏';
    const key=document.createElement('kbd');key.textContent='F11';full.append(key);
  }
  async function run(action){
    try{const next=await bridge.windowAction(action);if(next)update(next);}
    catch(error){
      const status=document.querySelector('#noteWindowStatus,#status');
      if(status)status.textContent=/No handler registered/.test(error.message)?'开发版后台尚未更新，请关闭新建窗口并退出 Fomo，再重新打开开发版。':error.message;
    }
  }
  label(minimize,'最小化窗口','minimize');
  minimize.className=maximize.className='writing-window-control';
  close.before(minimize,maximize);
  const tools=document.querySelector('.writing-window-tools'),panel=tools?.querySelector(':scope > div');
  panel?.append(full);
  function positionMenu(menu){
    if(!menu.open)return;
    const rect=menu.querySelector('summary').getBoundingClientRect();
    const popup=menu.querySelector('div');
    popup.style.right=Math.round(Math.max(8,Math.min(innerWidth-rect.right,innerWidth-popup.offsetWidth-8)))+'px';
    popup.style.top=Math.round(rect.bottom+5)+'px';
  }
  if(tools&&panel){
    tools.addEventListener('toggle',()=>positionMenu(tools));
    window.addEventListener('resize',()=>positionMenu(tools));
    const summary=tools.querySelector('summary');
    summary.innerHTML=document.body.classList.contains('long-writing')?writingHeaderIcon('more'):window.memoIcons.more;summary.title='更多文稿操作';summary.setAttribute('aria-label','更多文稿操作');summary.onclick=event=>{event.preventDefault();tools.open=!tools.open;};
    const secondary=document.createElement('div');secondary.className='writing-secondary-actions';
    const sources=[['editNote','在应用内打开'],['pinCompose','窗口置顶'],['floatNote','窗口置顶'],['cancelCompose','清空草稿'],['cancelNote','放弃修改']];
    const pairs=[];
    for(const [id,title]of sources){
      const source=document.getElementById(id);if(!source)continue;
      const button=document.createElement('button');button.type='button';button.dataset.headerAction=id;button.textContent=title;
      button.onclick=()=>{tools.open=false;source.click();};secondary.append(button);pairs.push({source,button,title,id});
    }
    const documentGroup=document.createElement('div'),windowGroup=document.createElement('div'),discardGroup=document.createElement('div');
    for(const group of [documentGroup,windowGroup,discardGroup])group.className='writing-menu-group';
    for(const button of [...panel.children])if(button.tagName==='BUTTON'&&button!==full)documentGroup.append(button);
    for(const {button,id} of pairs){
      if(['cancelCompose','cancelNote'].includes(id))discardGroup.append(button);
      else if(['pinCompose','floatNote'].includes(id))windowGroup.append(button);
      else documentGroup.append(button);
    }
    const expand=document.createElement('button');
    if(expansion){
      expand.type='button';expand.textContent='展开写作';expand.dataset.headerAction='expandWriting';
      expand.onclick=()=>{tools.open=false;expansion.run();};
      documentGroup.append(expand);
    }
    const files=document.createElement('div');files.className='writing-menu-group';
    for(const button of documentGroup.querySelectorAll('[data-writing-action]')){
      if(['newDocument','importMarkdown','viewMarkdown','exportMarkdown'].includes(button.dataset.writingAction))files.append(button);
    }
    files.classList.add('fomo-document-actions');
    documentGroup.classList.add('fomo-document-actions');
    discardGroup.classList.add('fomo-document-actions');
    windowGroup.append(compactMinimize,compactMaximize,full);secondary.append(files,documentGroup,windowGroup,discardGroup);panel.prepend(secondary);
    const fileMenu=tools.querySelector('.file-actions');
    if(fileMenu){secondary.prepend(fileMenu);secondary.append(tools.querySelector('.file-stats'));}
    const stats=document.createElement('span');stats.className='writing-menu-stat';panel.append(stats);
    function syncMenu(){
      if(expansion)expand.hidden=!expansion.available();
      for(const {source,button,title,id}of pairs){
        button.disabled=source.disabled;button.hidden=['cancelNote','cancelCompose'].includes(id)&&document.body.classList.contains('long-writing')?true:id==='cancelNote'?!document.body.classList.contains('note-editing'):source.hidden;
        const toggle=id==='pinCompose'||id==='floatNote';
        button.textContent=toggle?(source.getAttribute('aria-pressed')==='true'?'取消窗口置顶':'窗口置顶'):title;
        if(toggle)button.setAttribute('aria-pressed',source.getAttribute('aria-pressed')||'false');
      }
      const reading=document.body.classList.contains('note-window')&&!document.body.classList.contains('note-editing');
      const count=reading?null:document.querySelector('#charCount,#noteCharCount');
      stats.textContent=count?.textContent?.trim()?`字数：${count.textContent.trim()}`:'';
      stats.hidden=!stats.textContent;
    }
    tools.addEventListener('toggle',()=>{if(tools.open)syncMenu();});
    const menuObserver=new MutationObserver(()=>{if(tools.open)syncMenu();});
    for(const {source}of pairs)menuObserver.observe(source,{attributes:true,attributeFilter:['disabled','hidden','aria-pressed']});
    tools.addEventListener('keydown',event=>{
      const buttons=[...panel.querySelectorAll('button')].filter(b=>!b.disabled&&!b.hidden&&b.getClientRects().length);
      if(!tools.open||!buttons.length||!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
      event.preventDefault();const index=buttons.indexOf(document.activeElement);
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:event.key==='ArrowDown'?(index+1)%buttons.length:(index<=0?buttons.length:index)-1;
      buttons[next].focus();
    });
  }
  function syncChrome(){
    const long=document.body.classList.contains('long-writing'),summary=tools?.querySelector('summary');
    const icon=long?writingSaveIcon:originalSaveIcon,closing=writingHeaderIcon('close');
    if(saveButton.innerHTML!==icon)saveButton.innerHTML=icon;
    if(close.innerHTML!==closing)close.innerHTML=closing;
    if(summary){const more=writingHeaderIcon('more');if(summary.innerHTML!==more)summary.innerHTML=more;}
    const mode=document.querySelector('#writingMode,#noteWritingMode');if(mode){const glyph=writingHeaderIcon(long?'compactWriting':'expandWriting');if(mode.innerHTML!==glyph)mode.innerHTML=glyph;}
    for(const [selector,glyph] of [['#newCompose,#composeNote','plus'],['#pinCompose,#floatNote','pin'],['#editNote','window']]){
      const button=document.querySelector(selector);if(button){const markup=writingHeaderIcon(glyph);if(button.innerHTML!==markup)button.innerHTML=markup;}
    }
    label(minimize,'最小化窗口','minimize');
    const restore=state.maximized||state.fullscreen;
    label(maximize,restore?'还原窗口':'最大化窗口',restore?'restoreWindow':'maximize');
  }
  update(state);syncChrome();void run('state');
  new MutationObserver(syncChrome).observe(document.body,{attributes:true,attributeFilter:['class']});
  minimize.onclick=()=>run('minimize');
  maximize.onclick=()=>run('maximize');
  full.onclick=()=>{full.closest('details').open=false;run('fullscreen');};
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||document.querySelector('dialog[open]'))return;
    if(event.key==='Escape'&&document.querySelector('.writing-inline-field,.writing-search-bar:not([hidden]),.writing-window-tools[open],.writing-context-menu:not([hidden])'))return;
    if(event.key==='F11'||event.key==='Escape'&&state.fullscreen){
      event.preventDefault();event.stopImmediatePropagation();
      run(event.key==='F11'?'fullscreen':'exit-fullscreen');
    }
  },true);
  bridge.onWindowState?.(update);
  run('state');
}
