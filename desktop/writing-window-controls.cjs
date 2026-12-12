'use strict';

function windowState(win){
  return {maximized:win.isMaximized(),fullscreen:win.isFullScreen()};
}
function installWindowControls(win){
  const notify=()=>{if(!win.isDestroyed())win.webContents.send('writing-window:state',windowState(win));};
  for(const event of ['maximize','unmaximize','enter-full-screen','leave-full-screen','restore'])win.on(event,notify);
}
function windowAction(win,action){
  switch(action){
    case 'minimize': win.minimize(); break;
    case 'maximize':
      if(win.isFullScreen())win.setFullScreen(false);
      else if(win.isMaximized())win.restore();
      else win.maximize();
      break;
    case 'fullscreen': win.setFullScreen(!win.isFullScreen()); break;
    case 'exit-fullscreen': if(win.isFullScreen())win.setFullScreen(false); break;
    case 'state': break;
    default: throw Error('未知窗口操作');
  }
  return windowState(win);
}

module.exports={windowAction,installWindowControls};

