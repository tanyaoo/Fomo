'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const child=require('node:child_process').spawn(electron,['--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
  const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
  const {app,BrowserWindow}=electron;app.setPath('userData',fs.mkdtempSync(path.join(root,'work/insert-actions-')));app.on('window-all-closed',()=>{});
  app.whenReady().then(async()=>{
    const win=new BrowserWindow({show:false,webPreferences:{contextIsolation:false,nodeIntegration:false}});
    await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><html><head></head><body><div id="editor"></div><div id="messages"></div></body></html>'));
    for(const file of ['icons.js','core.js','markup.js','editor.js'])await win.webContents.executeJavaScript(fs.readFileSync(path.join(root,'dist',file),'utf8'));
    await win.webContents.insertCSS(fs.readFileSync(path.join(root,'dist/long-writing.css'),'utf8'));
    const result=await win.webContents.executeJavaScript(`(()=>{try{
      const mount=document.querySelector('#editor'),editor=MemoEditor.create(mount,{});
      mount.addEventListener('writing-message',event=>{document.querySelector('#messages').textContent=event.detail;});
      let imageRequested=0;mount.addEventListener('writing-insert-image',()=>{imageRequested++;});
      const api=MemoEditor.createFormatMenu(mount,editor,{onClipboard:()=>true,onCopyAs:()=>true,onReadClipboardText:()=>'',getDocument:()=>MemoEditor.imageDocument(editor,[]),onMarkdown:()=>{}});
      const click=(name,fields)=>{
        mount.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:20,clientY:20}));
        api.menu.querySelector('[data-writing-action=insertMenu]').click();
        api.menu.querySelector('[data-insert-item='+name+']').click();
        if(!fields)return;
        const dialog=document.querySelector('dialog[open]');
        [...dialog.querySelectorAll('textarea,input')].forEach((field,i)=>field.value=fields[i]);
        dialog.querySelector('form').requestSubmit();
        if(dialog.open)throw Error(dialog.querySelector('[role=status]').textContent);
      };
      editor.setHTML('<p>续写检查</p>');editor.focusEnd();
      api.show(20,20);
      if(!api.menu.querySelector('[data-edit-action=undo]').disabled||!api.menu.querySelector('[data-edit-action=redo]').disabled||!api.menu.querySelector('[data-writing-action=copyAsMarkdown]').disabled)throw Error('无历史或无选区时应禁用对应操作');
      click('math',['x^2']);
      editor.insertText('公式后的正文');
      if(!editor.getHTML().endsWith('<p>公式后的正文</p>'))throw Error('插入文末公式后应在下一段续写');
      editor.setHTML('<p>目录前</p>');editor.focusEnd();
      click('toc');editor.insertText('目录后的正文');
      if(!editor.getHTML().endsWith('<p>目录后的正文</p>'))throw Error('插入文末目录后应在下一段续写');
      editor.setHTML('<h1>第一章</h1><p>正文</p><h2>小节</h2>');editor.focusTextBlock(1,1);
      mount.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:innerWidth-1,clientY:innerHeight-1}));
      const trigger=api.menu.querySelector('[data-writing-action=insertMenu]');
      trigger.dispatchEvent(new PointerEvent('pointerenter'));
      const rect=trigger.nextElementSibling.getBoundingClientRect();
      if(rect.left<7||rect.top<7||rect.right>innerWidth-7||rect.bottom>innerHeight-7)throw Error('插入子菜单越过窗口');
      trigger.focus();trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
      if(document.activeElement.dataset.insertItem!=='image')throw Error('右方向键未进入插入子菜单');
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
      if(document.activeElement!==trigger)throw Error('左方向键未返回父菜单');
      click('toc');click('math',[String.fromCharCode(92)+'frac{a}{b}']);click('frontmatter',['title: 文稿']);
      const paragraph=mount.querySelector('.ProseMirror > p');
      const range=document.createRange();range.selectNodeContents(paragraph);range.collapse(false);
      getSelection().removeAllRanges();getSelection().addRange(range);
      return new Promise(resolve=>setTimeout(()=>{
        try{
          click('footnote',['脚注说明']);
          click('linkref',['来源','https://example.org']);
          click('image');
          const html=editor.getHTML(),markdown=MemoMarkdown.toMarkdown(html);
          editor.setHTML(MemoMarkdown.fromMarkdown(markdown).html);
          const reopened=editor.getHTML();
          const previous=editor.getHTML();
          document.body.classList.add('fomo-shell','long-writing');
          editor.setHTML('<pre><code>const value = 1;</code></pre><p></p>');
          mount.querySelector('pre').dispatchEvent(new PointerEvent('pointerover',{bubbles:true}));
          const codeToolbar=document.querySelector('.writing-code-toolbar');
          if(codeToolbar.hidden)throw Error('代码块工具未显示');
          codeToolbar.querySelector('button').click();
          const languageDialog=document.querySelector('.writing-language-dialog[open]');
          if(!languageDialog)throw Error('代码语言编辑未打开');
          languageDialog.querySelector('input').value='javascript';
          languageDialog.querySelector('form').requestSubmit();
          if(!editor.getHTML().includes('data-language="javascript"'))throw Error('代码语言未保存');
          editor.setHTML('<p><img data-image-index="0"></p><p>图后正文</p>');
          mount.querySelector('.editor-inline-image').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
          const captionDialog=document.querySelector('dialog[open]');
          if(!captionDialog)throw Error('图片说明编辑未打开');
          captionDialog.querySelector('textarea').value='湖边的清晨';
          captionDialog.querySelector('form').requestSubmit();
          const captionHTML=editor.getHTML();
          const source='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
          const exported=MemoMarkdown.toMarkdown(captionHTML,{images:[source]});
          editor.setHTML(MemoMarkdown.fromMarkdown(exported,{images:[]}).html);
          if(!editor.getHTML().includes('alt="湖边的清晨"'))throw Error('图片说明往返丢失');
          if(mount.querySelector('.writing-image-caption')?.textContent!=='湖边的清晨')throw Error('图片说明未显示');
          editor.command('undo');
          editor.setHTML(previous);
          document.body.classList.remove('long-writing');

          editor.goToHeading(editor.headings()[0].pos);editor.insertText('新');
          resolve({html,markdown,reopened,toc:mount.querySelector('.writing-structure-toc nav').textContent,math:!!mount.querySelector('math mfrac'),imageRequested});
        }catch(error){resolve({error:error.stack});}
      },30));
    }catch(error){return {error:String(error&&error.stack||error)}}})()`);
    if(result.error)throw Error(result.error);
    assert.match(result.html,/data-writing-block="yaml"/);
    assert.match(result.html,/data-writing-footnote="1"/);
    assert.match(result.html,/data-writing-ref="ref-1"/);
    assert.match(result.reopened,/data-body="脚注说明"/);
    assert.match(result.markdown,/\[来源\]\[ref-1\]/);
    assert.match(result.toc,/新第一章/);
    assert.equal(result.math,true);
    assert.equal(result.imageRequested,1);
    console.log('PASS: context menu writes and round-trips all five structured features');app.exit(0);
  }).catch(error=>{console.error(error);app.exit(1);});
}
