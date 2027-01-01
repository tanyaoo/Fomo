'use strict';
/** Main-frame-only IPC authorization. Exact pathname, protocol and authority. */
function trustedWindowFrame(event, window, expectedURL, {allowSearch=false}={}) {
  if(!window||window.isDestroyed()||!event||event.sender!==window.webContents||!event.senderFrame||event.senderFrame!==window.webContents.mainFrame)return false;
  try {
    const actual=new URL(event.senderFrame.url),expected=new URL(expectedURL);
    if(window.webContents.getURL()!==actual.href||actual.hash)return false;
    if(allowSearch)actual.search='';
    return actual.href===expected.href;
  }catch{return false;}
}
const NOTE_VIEW='fomo://app/note.html';
// Entry roles are supplied by the main-process window registry, not by the renderer.
function trustedWritingHost(event, entries, composeURL) {
  return entries.find(entry=>{
    if(typeof composeURL==='string'&&composeURL&&entry.viewURL===composeURL)return trustedWindowFrame(event,entry.window,composeURL,{allowSearch:true});
    return entry.viewURL==null&&trustedWindowFrame(event,entry.window,NOTE_VIEW);
  });
}
module.exports={trustedWindowFrame,trustedWritingHost,NOTE_VIEW};

