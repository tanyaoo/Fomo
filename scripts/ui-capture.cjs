'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
// Require a visible, stable expected DOM before and after capture. Two paint
// frames then prime compositor; capture the second frame to avoid stale startup.
async function captureStable(win,file,ready='true'){
 const ev=code=>win.webContents.executeJavaScript(code,true);
 async function verify(){assert.ok(await ev(ready),'Expected visible UI before screenshot: '+ready);}
 await verify();
 await ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 await win.webContents.capturePage();
 await pause(90);
 await ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 await verify();
 const image=await win.webContents.capturePage();
 await verify();
 assert.ok(!image.isEmpty(),'Empty screenshot: '+file);
 fs.writeFileSync(file,image.toPNG());
}
module.exports={captureStable};

