'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.versions.electron){
  const {spawnSync}=require('node:child_process');
  const executable=process.env.FOMO_TEST_ELECTRON||require('electron');
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const run=spawnSync(executable,['--no-sandbox','--disable-gpu',__filename],{stdio:'inherit',timeout:30000,env});
  if(run.error)throw run.error;
  process.exitCode=run.status===0?0:1;
}else{
  const {app,BrowserWindow}=require('electron');
  const testRoot=path.join(__dirname,'..','work');fs.mkdirSync(testRoot,{recursive:true});
  app.setPath('userData',fs.mkdtempSync(path.join(testRoot,'inline-images-')));
  app.whenReady().then(async()=>{
    const win=new BrowserWindow({show:false,webPreferences:{contextIsolation:false,nodeIntegration:false}});
    await win.loadURL('data:text/html,<html><body><div id="editor"></div></body></html>');
    const root=path.resolve(__dirname,'..');
    for(const file of ['dist/icons.js','dist/image-lightbox.js','dist/core.js','dist/markup.js','dist/editor.js'])await win.webContents.executeJavaScript(fs.readFileSync(path.join(root,file),'utf8'));
    const result=await win.webContents.executeJavaScript(`(()=>{try{
      const images=['data:image/png;base64,AA==','data:image/png;base64,AQ=='];
      const html=MemoEditor.prepareImages('<p>before</p><p>after</p>',images);
      const editor=MemoEditor.create(document.querySelector('#editor'),{imageSource:i=>images[i]});
      editor.setHTML(html);
      const legacy=editor.getImageIndexes().join(',');
      editor.setHTML('<p>before<img data-image-index="1">middle<img data-image-index="0">after</p>');
      const saved=MemoEditor.imageDocument(editor,images);
      const restored=MemoEditor.prepareImages(saved.html,saved.images);
      editor.setHTML(restored);
      const result={legacy,order:saved.images,html:saved.html,roundtrip:editor.getImageIndexes(),text:editor.getText(),card:MemoMarkup.clean(saved.html),images:document.querySelectorAll('.editor-inline-image').length};
      editor.setHTML('<p>only<img data-image-index="1">one</p>');result.afterDelete=MemoEditor.imageDocument(editor,images);return result;}catch(error){return {error:error.stack||String(error)}}
    })()`);
    if(result.error)throw Error(result.error);
    const assert=require('node:assert/strict');
    assert.equal(result.legacy,'0,1');assert.deepEqual(result.order,['data:image/png;base64,AQ==','data:image/png;base64,AA==']);
    assert.deepEqual(result.roundtrip,[0,1]);assert.equal(result.text,'beforemiddleafter');assert.equal(result.images,2);assert.doesNotMatch(result.card,/data-image-index/);assert.deepEqual(result.afterDelete.images,['data:image/png;base64,AQ==']);assert.match(result.afterDelete.html,/data-image-index="0"/);
    console.log('PASS: inline image order, legacy fallback, round trip, and card rendering');app.exit(0);
  }).catch(error=>{console.error(error);app.exit(1);});
}
