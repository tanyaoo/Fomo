export function installWritingWindowControls(bridge){
  if(!bridge?.windowAction)return;
  const close=document.querySelector('#closeCompose,#closeNote');
  if(!close)return;
  const minimize=document.createElement('button'),maximize=document.createElement('button');
  const full=document.createElement('button');
  full.dataset.writingAction='fullscreen';
  let state={};
  function label(button,title,icon){
    button.type='button';button.title=title;button.setAttribute('aria-label',title);
    button.innerHTML=window.memoIcons[icon];
  }
  function update(next){
    state=next;
    const restore=state.maximized||state.fullscreen;
    label(maximize,restore?'还原窗口':'最大化窗口',restore?'restoreWindow':'maximize');
    full.textContent=state.fullscreen?'退出全屏（F11）':'全屏（F11）';
  }
  async function run(action){
    try{const next=await bridge.windowAction(action);if(action==='state')update(next);}
    catch(error){
      const status=document.querySelector('#noteWindowStatus,#status');
      if(status)status.textContent=/No handler registered/.test(error.message)?'开发版后台尚未更新，请关闭新建窗口并退出 Fomo，再重新打开开发版。':error.message;
    }
  }
  label(minimize,'最小化窗口','minimize');
  minimize.className=maximize.className='writing-window-control';
  close.before(minimize,maximize);
  document.querySelector('.writing-window-tools>div')?.append(full);
  update(state);
  minimize.onclick=()=>run('minimize');
  maximize.onclick=()=>run('maximize');
  full.onclick=()=>{full.closest('details').open=false;run('fullscreen');};
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||document.querySelector('dialog[open]'))return;
    if(event.key==='F11'||event.key==='Escape'&&state.fullscreen){
      event.preventDefault();event.stopImmediatePropagation();
      run(event.key==='F11'?'fullscreen':'exit-fullscreen');
    }
  },true);
  bridge.onWindowState?.(update);
  run('state');
}
