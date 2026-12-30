(()=> {
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const dir=fs.mkdtempSync(path.join(root,'work/review-rail-')),env={...process.env,FOMO_REVIEW_RAIL_DIR:dir};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:150000});if(child.error)throw child.error;process.exitCode=child.status??1;return;
}
const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),dir=process.env.FOMO_REVIEW_RAIL_DIR,data=path.join(dir,'data'),id='20261230090000-0000000000000093',now='2026-12-30T07:30:00Z';
process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.FOMO_ISOLATED_TEST='1';app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));fs.mkdirSync(data);
const paragraphs=['好的写作不是不断添加内容，而是让每一个观点都能被读者看懂。记录的意义在于让大脑获得一个可以观察自己的空间。','有时候我们认为自己掌握了某种知识，实际上只是熟悉了词语。把一个概念用自己的语言清楚解释出来，才是有效的检查。','日常中，许多判断都来自经验。只有把依据写出来，我们才有机会重新检查自己的决定。','当结论出现问题时，应当回到具体事实和原来的假设，而不是急于给自己找一个解释。','从认知到行动，最重要的是建立可以重复验证的反馈机制。这也是记录所能带来的长期价值。'];
const html='<h1>关于记录与思考</h1>'+paragraphs.map(t=>'<p>'+t+'</p>').join('')+Array.from({length:18},(_,i)=>'<h2>第 '+(i+1)+' 节</h2><p>'+paragraphs[i%paragraphs.length]+'</p>').join('');
const stateFile=path.join(data,'state.json');fs.writeFileSync(stateFile,JSON.stringify(Core.upgrade({theme:'light',display:{accentTheme:'green'},memos:[{id,form:'document',content:'关于记录与思考\n'+paragraphs.join('\n'),html,created:now,updated:now,images:[]}]})));
const wait=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true),click=(w,q)=>ev(w,'document.querySelector('+JSON.stringify(q)+').click()');
async function until(check,label){for(let i=0;i<240;i++){if(await check())return;await wait(35);}throw Error('timeout '+label);}
async function host(name,exclude=[]){let w;await until(()=>w=BrowserWindow.getAllWindows().find(v=>!exclude.includes(v)&&v.webContents.getURL().endsWith('/'+name+'.html')),name);return w;}
async function shot(w,name){for(let i=0;i<3;i++){try{await wait(200);w.webContents.invalidate();await w.webContents.capturePage();await wait(100);const img=await w.webContents.capturePage();if(img.isEmpty())throw Error('empty');fs.writeFileSync(path.join(dir,name+'.png'),img.toPNG());return;}catch(e){if(i===2)throw e}}}
async function selectBlock(w,index,start,len,q='#noteEditor'){
 await ev(w,'(()=>{const e=document.querySelector('+JSON.stringify(q)+').memoEditor;e.focusTextBlock('+index+','+start+');const s=e.getSelection();e.restoreSelection({anchor:s.anchor,head:s.anchor+'+len+'})})()');
}
async function menu(w,q='#noteEditor',m='#noteContextMenu'){await ev(w,'document.querySelector('+JSON.stringify(q)+').dispatchEvent(new KeyboardEvent("keydown",{key:"F10",shiftKey:true,bubbles:true,cancelable:true}))');await until(()=>ev(w,'!document.querySelector('+JSON.stringify(m)+').hidden'),'menu');}
async function addComment(w,text,q='#noteEditor',m='#noteContextMenu'){
 await menu(w,q,m);await click(w,m+' [data-writing-action=comment]');await until(()=>ev(w,'!!document.querySelector(".writing-review-form textarea")&&!document.querySelector("#writingReviewRail").hidden'),'right-side comment composer');
 await ev(w,'document.querySelector(".writing-review-form textarea").value='+JSON.stringify(text)+';document.querySelector(".writing-review-form").requestSubmit()');
 await until(()=>ev(w,'!document.querySelector(".writing-review-form")&&!!document.querySelector(".writing-review-comment-body")'),'comment card');
}
async function reaction(w,value,q='#noteEditor',m='#noteContextMenu'){await menu(w,q,m);await click(w,m+' [data-writing-action=reactionMenu]');await click(w,m+' [data-reaction='+value+']');await until(()=>ev(w,'!!document.querySelector(".writing-review-reaction")'),'right-side reaction');}
const width=w=>ev(w,'document.querySelector(".note-window-content").getBoundingClientRect().width');
app.whenReady().then(async()=>{
 const main=await host('index');await until(()=>ev(main,'!!document.querySelector("#editor")?.memoEditor'),'main');
 await ev(main,'memoDesktop.openNote("'+id+'")');let doc=await host('note');doc.setContentSize(1090,850);await until(()=>ev(doc,'document.body.classList.contains("long-writing")&&!document.querySelector("#noteEditor").hidden&&!!document.querySelector("#noteEditor")?.memoEditor&&!!document.querySelector("#noteEditor h1")'),'document');
 doc.focus();await wait(300);const originalWidth=await width(doc);assert.ok(await ev(doc,'document.querySelector("#writingReviewRail").hidden'),'no empty review rail before annotations');
 await selectBlock(doc,2,5,9);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=comment]');await until(()=>ev(doc,'!!document.querySelector(".writing-review-form textarea")&&document.querySelector("#writingReviewRail").dataset.docked==="true"'),'docked composer');await shot(doc,'01-compose-comment');
 await ev(doc,'document.querySelector(".writing-review-form textarea").value="这段描述值得再核对依据";document.querySelector(".writing-review-form").requestSubmit()');await until(()=>ev(doc,'!!document.querySelector(".writing-review-comment-body")'),'saved comment card');
 await wait(100);assert.equal(await width(doc),originalWidth,'paper width preserved when review rail docks');const geometry=await ev(doc,'(()=>{const mark=document.querySelector("#noteEditor span[data-writing-comment]"),card=document.querySelector(".writing-review-card:not(.writing-review-form)"),paper=document.querySelector(".note-window-content"),rail=document.querySelector("#writingReviewRail");return {mark:mark.getBoundingClientRect().top,card:card.getBoundingClientRect().top,paperRight:paper.getBoundingClientRect().right,railLeft:rail.getBoundingClientRect().left,background:getComputedStyle(mark).backgroundColor}})()');assert.ok(Math.abs(geometry.mark-geometry.card)<=10,JSON.stringify(geometry));assert.ok(geometry.paperRight<geometry.railLeft&&geometry.background!=='rgba(0, 0, 0, 0)',JSON.stringify(geometry));
 await ev(doc,'(()=>{const e=document.querySelector("#noteEditor").memoEditor;e.selectReviewAnchor(document.querySelector("#noteEditor span[data-writing-comment]"))})()');await reaction(doc,'idea');await until(()=>ev(doc,'!!document.querySelector(".writing-review-card .writing-review-reactions .writing-review-reaction")'),'comment reaction badge');
 await click(doc,'.writing-review-card .writing-review-reactions .writing-review-emoji-add');await until(()=>ev(doc,'!!document.querySelector(".writing-emoji-picker input")'),'full emoji picker');
 await ev(doc,'document.querySelector(".writing-emoji-picker input").value="green book";document.querySelector(".writing-emoji-picker input").dispatchEvent(new Event("input"))');
 await until(()=>ev(doc,'[...document.querySelectorAll(".writing-emoji-results button")].some(b=>b.textContent==="📗")'),'catalog emoji search');await shot(doc,'02a-emoji-picker');
 await ev(doc,'[...document.querySelectorAll(".writing-emoji-results button")].find(b=>b.textContent==="📗").click()');
 await until(()=>ev(doc,'document.querySelectorAll(".writing-review-card .writing-review-reactions .writing-review-reaction").length===2'),'multiple reactions');
 assert.ok(await ev(doc,'document.querySelector("#noteEditor [data-writing-reaction-values]").dataset.writingReactionValues.includes("emoji-1f4d7")'));
 await ev(doc,'[...document.querySelectorAll(".writing-review-card .writing-review-reaction")].find(b=>b.textContent.includes("📗")).click()');
 await until(()=>ev(doc,'document.querySelectorAll(".writing-review-card .writing-review-reactions .writing-review-reaction").length===1'),'remove individual reaction');
 await ev(doc,'document.querySelector("#noteEditor").memoEditor.command("undo")');await until(()=>ev(doc,'document.querySelectorAll(".writing-review-card .writing-review-reactions .writing-review-reaction").length===2'),'undo individual removal');
 await selectBlock(doc,4,4,7);await reaction(doc,'done');await until(()=>ev(doc,'document.querySelectorAll(".writing-review-reaction-card").length===1'),'separate reaction badge');
 await click(doc,'.writing-review-reaction-card .writing-review-emoji-add');await until(()=>ev(doc,'!!document.querySelector(".writing-emoji-picker input")'),'standalone picker');
 await ev(doc,'document.querySelector(".writing-emoji-picker input").value="hundred points";document.querySelector(".writing-emoji-picker input").dispatchEvent(new Event("input"))');
 await until(()=>ev(doc,'[...document.querySelectorAll(".writing-emoji-results button")].some(b=>b.textContent==="💯")'),'standalone emoji search');
 await ev(doc,'[...document.querySelectorAll(".writing-emoji-results button")].find(b=>b.textContent==="💯").click()');
 await until(()=>ev(doc,'document.querySelectorAll(".writing-review-reaction-card .writing-review-reaction").length===2'),'standalone multiple reactions');
 await selectBlock(doc,5,2,8);await addComment(doc,'这个观点需要留作后续写作方向');await until(()=>ev(doc,'document.querySelectorAll(".writing-review-comment-body").length===2'),'two comments');await ev(doc,'document.querySelector("#noteEditor").memoEditor.focusTextBlock(1,0)');await shot(doc,'02-comment-reaction-margin');
 const cardYs=await ev(doc,'[...document.querySelectorAll(".writing-review-card")].map(e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom]})');for(let i=1;i<cardYs.length;i++)assert.ok(cardYs[i][0]>=cardYs[i-1][1]-1,'overlapping cards');
 await click(doc,'.writing-review-card .writing-review-icon');await until(()=>ev(doc,'!!document.querySelector(".writing-review-form [data-remove-comment]")'),'edit from right card');await ev(doc,'document.querySelector(".writing-review-form textarea").value="已核对，保留该观点";document.querySelector(".writing-review-form").requestSubmit()');await until(()=>ev(doc,'[...document.querySelectorAll(".writing-review-comment-body")].some(e=>e.textContent==="已核对，保留该观点")'),'edited card');
 await ev(doc,'document.querySelector(".note-window-content").scrollTop=900');await until(()=>ev(doc,'document.querySelectorAll(".writing-review-card").length===0'),'scroll away');await ev(doc,'document.querySelector(".note-window-content").scrollTop=0');await until(()=>ev(doc,'document.querySelectorAll(".writing-review-card").length>=3'),'scroll back aligns');
 await click(doc,'.writing-review-toggle');await until(()=>ev(doc,'document.querySelector("#writingReviewRail").hidden'),'closed');assert.equal(await width(doc),originalWidth);await click(doc,'.writing-review-toggle');await until(()=>ev(doc,'!document.querySelector("#writingReviewRail").hidden'),'reopened');
 doc.setContentSize(500,680);await until(()=>ev(doc,'document.querySelector("#writingReviewRail").dataset.docked==="false"'),'narrow overlay');const narrowWidth=await width(doc);await shot(doc,'03-narrow-overlay');await click(doc,'.writing-review-toggle');await until(()=>ev(doc,'document.querySelector("#writingReviewRail").hidden'),'narrow closed');assert.equal(await width(doc),narrowWidth,'narrow paper not squeezed');await click(doc,'.writing-review-toggle');await until(()=>ev(doc,'!document.querySelector("#writingReviewRail").hidden'),'narrow reopen');
 doc.setContentSize(1500,850);await until(()=>ev(doc,'document.querySelector("#writingReviewRail").dataset.docked==="true"'),'wide dock');const ow=await width(doc);await click(doc,'.writing-outline-toggle');await until(()=>ev(doc,'document.body.classList.contains("writing-outline-docked")'),'left and right rails dock when room');assert.equal(await width(doc),ow);await shot(doc,'04-both-rails');await click(doc,'.writing-outline-toggle');
 await click(doc,'#saveNote');await until(()=>JSON.parse(fs.readFileSync(stateFile,'utf8')).memos.find(m=>m.id===id)?.html.includes('已核对，保留该观点'),'saved review marks');const saved=JSON.parse(fs.readFileSync(stateFile,'utf8')).memos.find(m=>m.id===id);assert.match(saved.html,/data-writing-comment-created/);assert.match(saved.html,/data-writing-reaction-id/);assert.match(saved.html,/data-writing-reaction-values/);
 await click(main,'#workspaceSettings');await until(()=>ev(main,'!!document.querySelector("#themeInput")?.getClientRects().length'),'settings');await ev(main,'document.querySelector("#themeInput").value="dark";document.querySelector("#themeInput").dispatchEvent(new Event("change",{bubbles:true}))');await until(()=>ev(doc,'document.body.classList.contains("dark")'),'dark');await click(main,'#closeDialog');doc.setContentSize(1090,850);await wait(250);await shot(doc,'05-dark-margin');
 await ev(main,'memoDesktop.newDocument()');const compose=await host('compose');await until(()=>ev(compose,'document.body.classList.contains("long-writing")&&!!document.querySelector("#composeEditor")?.memoEditor'),'new compose');compose.setContentSize(1090,850);await wait(300);await ev(compose,'document.querySelector("#composeEditor").memoEditor.setHTML("<h1>新文稿</h1><p>这是一段批注测试正文。</p>")');await selectBlock(compose,1,0,5,'#composeEditor');await addComment(compose,'托盘新文稿批注','#composeEditor','#composeContextMenu');await shot(compose,'06-new-writing-margin');assert.ok(await ev(compose,'!!document.querySelector("#composeEditor span[data-writing-comment]")'));

 // Real boundary regressions: partial selections preserve other reactions and the
 // unrelated text between disjoint review anchors must never acquire a badge.
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setHTML("<p><span data-writing-reaction=like data-writing-reaction-id=first>AB</span>CD<span data-writing-reaction=heart data-writing-reaction-id=second>EF</span>GH</p>")');
 await selectBlock(compose,0,1,5,'#composeEditor');
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setWritingReaction("idea")');
 const byChar=()=>ev(compose,'(()=>{const d=document.createElement("div");d.innerHTML=document.querySelector("#composeEditor").memoEditor.getHTML();return [...d.querySelectorAll("span[data-writing-reaction]")].flatMap(e=>[...e.textContent].map(c=>[c,e.dataset.writingReactionValues||e.dataset.writingReaction,e.dataset.writingReactionId]))})()');
 let marks=await byChar(),lookup=Object.fromEntries(marks.map(([c,v,id])=>[c,{v,id}]));
 assert.equal(lookup.A.v,'like');assert.equal(lookup.B.v,'like,idea');assert.equal(lookup.C.v,'idea');assert.equal(lookup.D.v,'idea');assert.equal(lookup.E.v,'heart,idea');assert.equal(lookup.F.v,'heart,idea');assert.notEqual(lookup.A.id,lookup.B.id);assert.equal(lookup.G,undefined);
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.command("undo")');
 marks=await byChar();assert.deepEqual(marks.map(a=>a.slice(0,2)),[['A','like'],['B','like'],['E','heart'],['F','heart']]);
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setHTML("<p><span data-writing-reaction=like data-writing-reaction-id=disjoint>AB</span>GAP<span data-writing-reaction=like data-writing-reaction-id=disjoint>CD</span></p>")');
 await until(()=>ev(compose,'!!document.querySelector('+JSON.stringify('[data-review-entry="reaction:disjoint:like"] button')+')'),'disjoint review card');
 await click(compose,'[data-review-entry="reaction:disjoint:like"] button');
 await until(()=>ev(compose,'!document.querySelector("#composeEditor span[data-writing-reaction]")'),'disjoint removal');
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.command("undo")');
 assert.deepEqual((await byChar()).map(a=>a[0]),['A','B','C','D']);
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setHTML("<p><span data-writing-comment=comment-a data-writing-comment-body=批注>AB</span>GAP<span data-writing-comment=comment-a data-writing-comment-body=批注>CD</span></p>")');
 await until(()=>ev(compose,'!!document.querySelector('+JSON.stringify('[data-review-entry="comment:comment-a"] .writing-review-emoji-add')+')'),'disjoint comment card');await click(compose,'[data-review-entry="comment:comment-a"] .writing-review-emoji-add');
 await until(()=>ev(compose,'!!document.querySelector(".writing-emoji-results button")'),'comment picker');
 await ev(compose,'document.querySelector(".writing-emoji-results button").click()');
 await until(()=>ev(compose,'!!document.querySelector("#composeEditor span[data-writing-reaction]")'),'disjoint comment reaction');
 assert.deepEqual((await byChar()).map(a=>a[0]),['A','B','C','D'],'unmarked gap remains plain');
 // A mixed comment range must not accidentally edit one of its annotations.
 await selectBlock(compose,0,0,5,'#composeEditor');
 assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.openWritingComment()'),false);
 assert.equal(await ev(compose,'!!document.querySelector(".writing-review-form")'),false);
 // Earlier versions could reuse one ID for different sets of reactions; keep the
 // distinct cards and only remove the intended group.
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setHTML("<p><span data-writing-reaction=like data-writing-reaction-id=old-same>AB</span>GAP<span data-writing-reaction=heart data-writing-reaction-id=old-same>CD</span></p>")');
 await until(()=>ev(compose,'document.querySelectorAll(".writing-review-reaction-card").length===2'),'old mixed id cards');
 await click(compose,'[data-review-entry="reaction:old-same:like"] button');
 await until(async()=>(await byChar()).map(a=>a[0]).join('')==='CD','old mixed id exact removal');
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.setHTML("<p>尚未提交的评论也需要保留。</p>")');
 await selectBlock(compose,0,0,5,'#composeEditor');await menu(compose,'#composeEditor','#composeContextMenu');await click(compose,'#composeContextMenu [data-writing-action=comment]');
 await until(()=>ev(compose,'!!document.querySelector(".writing-review-form textarea")'),'draft form');
 await ev(compose,'document.querySelector(".writing-review-form textarea").value="尚未提交的内容"');
 await click(compose,'.writing-review-toggle');await until(()=>ev(compose,'document.querySelector("#writingReviewRail").hidden'),'draft rail collapsed');
 assert.equal(await ev(compose,'document.querySelector(".writing-review-form textarea").value'),'尚未提交的内容');
 await click(compose,'.writing-review-toggle');await until(()=>ev(compose,'!document.querySelector("#writingReviewRail").hidden'),'draft rail reopened');
 assert.equal(await ev(compose,'document.querySelector(".writing-review-form textarea").value'),'尚未提交的内容');
 await ev(compose,'document.querySelector(".writing-review-form").requestSubmit()');
 await until(()=>ev(compose,'document.querySelector(".writing-review-comment-body")?.textContent==="尚未提交的内容"'),'draft saved after reopening');
 console.log('PASS: partial reaction selection, disjoint anchors, undo, and unsent comment collapse/reopen');
 console.log('PASS: review rail creation, aligned cards, same-anchor and separate reactions, edit, scroll, collapse, narrow overlay, both rails, dark mode, persisted marks and new long writing '+dir);app.exit(0);
}).catch(e=>{console.error(e);console.log('Evidence '+dir);app.exit(1)});
require('../desktop/main.cjs');
})()
