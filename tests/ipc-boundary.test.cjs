'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {trustedWindowFrame,trustedWritingHost,NOTE_VIEW}=require('../desktop/ipc-boundary.cjs');
const {allowMultipleInstances}=require('../desktop/development-profile.cjs');
function fixture(url){const frame={url},contents={mainFrame:frame,getURL:()=>frame.url},window={webContents:contents,isDestroyed:()=>false};return {frame,contents,window,event:{sender:contents,senderFrame:frame}};}
test('packaged startup cannot bypass single instance lock with a development environment variable',()=>{
 assert.equal(allowMultipleInstances(true,{MEMOFLOW_ALLOW_MULTI_INSTANCE:'1'}),false);
 assert.equal(allowMultipleInstances(false,{MEMOFLOW_ALLOW_MULTI_INSTANCE:'1'}),true);
 assert.equal(allowMultipleInstances(false,{}),false);
});
test('window IPC guards reject foreign senders, subframes, unexpected URLs and destroyed windows',()=>{
 const url='file:///D:/test/dist/float.html',f=fixture(url);
 assert.equal(trustedWindowFrame(f.event,f.window,url),true);
 assert.equal(trustedWindowFrame({...f.event,sender:{}},f.window,url),false);
 assert.equal(trustedWindowFrame({...f.event,senderFrame:{url}},f.window,url),false);
 assert.equal(trustedWindowFrame(f.event,f.window,'file:///D:/test/dist/note.html'),false);
 assert.equal(trustedWindowFrame(f.event,{...f.window,isDestroyed:()=>true},url),false);
 f.frame.url='https://example.invalid/float.html';assert.equal(trustedWindowFrame(f.event,f.window,url),false);
});
test('compose may carry a draft query, but not a different origin, path or unexpected fragment',()=>{
 const url='file:///D:/test/dist/compose.html',f=fixture(url+'?draft=token');
 assert.equal(trustedWindowFrame(f.event,f.window,url,{allowSearch:true}),true);
 assert.equal(trustedWindowFrame(f.event,f.window,url),false);
 f.frame.url=url+'?draft=token#unexpected';assert.equal(trustedWindowFrame(f.event,f.window,url,{allowSearch:true}),false);
 f.frame.url='file:///D:/other/dist/compose.html?draft=token';assert.equal(trustedWindowFrame(f.event,f.window,url,{allowSearch:true}),false);
});
test('trusted writing registry separates note and compose roles and checks the current URL',()=>{
 const composeURL='file:///D:/test/dist/compose.html',c=fixture(composeURL+'?draft=token'),n=fixture(NOTE_VIEW);
 const compose={window:c.window,viewURL:composeURL},note={window:n.window},hosts=[compose,note];
 assert.equal(trustedWritingHost(c.event,hosts,composeURL),compose);
 assert.equal(trustedWritingHost(n.event,hosts,composeURL),note);
 n.frame.url=NOTE_VIEW+'?draft=token';assert.equal(trustedWritingHost(n.event,hosts,composeURL),undefined);
 n.frame.url=composeURL;assert.equal(trustedWritingHost(n.event,hosts,composeURL),undefined);
 c.frame.url=NOTE_VIEW;assert.equal(trustedWritingHost(c.event,hosts,composeURL),undefined);
 c.frame.url=composeURL;c.contents.getURL=()=>NOTE_VIEW;assert.equal(trustedWritingHost(c.event,hosts,composeURL),undefined);
 c.contents.getURL=()=>composeURL;c.frame.url=composeURL+'#old';assert.equal(trustedWritingHost(c.event,hosts,composeURL),undefined);
 c.frame.url=composeURL;assert.equal(trustedWritingHost({...c.event,senderFrame:{url:composeURL}},hosts,composeURL),undefined);
});

