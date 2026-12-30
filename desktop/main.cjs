'use strict';
if (process.argv.includes('--fomo-dev-preview')) process.env.WRITEOOM_DEV_PREVIEW = '1';
const { app, BrowserWindow, Menu, Tray, nativeImage, globalShortcut, ipcMain, protocol, net, shell, dialog, session, screen, Notification } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { atomicWrite } = require('./file-store.cjs');
const {installEditContextMenu}=require('./edit-context-menu.cjs');
const { StorageLocation } = require('./storage-location.cjs');
const { developmentProfile, validateDevelopmentDirectory } = require('./development-profile.cjs');
const { installationOrigin } = require('./install-origin.cjs');
const { NoteWindows } = require('./note-windows.cjs');
const { ComposeWindow } = require('./compose-window.cjs');
const { migrateLegacyProfile, adoptLegacyCryptKey } = require('./profile-migration.cjs');
const { Updates, RELEASES } = require('./updates.cjs');
const { AiSettings } = require('./ai-settings.cjs');
const { runAgent } = require('./ai-agent.cjs');
const { buildLibraryContext } = require('./ai-library-context.cjs');
const MemoCore = require('../dist/core.js');
require('./ai-conversations.cjs').installConversationStore(require('./file-store.cjs').FileStore);
const { importBackup } = require('./source-import.cjs');
const { SCHEMES: NOTE_SCHEMES, parseNoteLink, findNoteLink } = require('./protocol-links.cjs');
// Keep the legacy origin for the main window so existing pinned tags, folds and
// Keep the memo-flow origin for existing localStorage. New note links use fomo://.
const HOME = 'memo-flow://app/index.html';
const REPOSITORY = 'https://github.com/tanyaoo/Fomo';
const execFileAsync=promisify(execFile);
async function installedFontFamilies(){
  if(process.platform!=='win32')return [];
  const script="[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new();Add-Type -AssemblyName System.Drawing;$fonts=[System.Drawing.Text.InstalledFontCollection]::new();$names=@($fonts.Families|ForEach-Object {$_.Name});foreach($key in @('HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts','HKCU:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts')){if(Test-Path $key){$names+=@((Get-Item $key).GetValueNames()|Where-Object {$_ -match '^PingFang SC (Thin|Ultralight|Light|Regular|Medium|Semibold) \\(TrueType\\)$'}|ForEach-Object {$_ -replace ' \\(TrueType\\)$',''})}};@($names|Sort-Object -Unique)|ConvertTo-Json -Compress";
  try{const {stdout}=await execFileAsync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,maxBuffer:1024*1024,timeout:6000});const list=JSON.parse(stdout||'[]');return (Array.isArray(list)?list:[list]).filter(name=>typeof name==='string'&&name.length<=120).slice(0,600);}catch{return [];}
}
function readBuildIdentity(){try{return JSON.parse(fsSync.readFileSync(path.join(app.getAppPath(),'dist','build-info.json'),'utf8'));}catch{return null;}}
protocol.registerSchemesAsPrivileged([{ scheme: 'fomo', privileges: { standard: true, secure: true, supportFetchAPI: true } },{ scheme: 'writeboom', privileges: { standard: true, secure: true, supportFetchAPI: true } },{ scheme: 'memo-flow', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
let window, tray, store, location, noteWindows, changingLocation = false, allowClose = false, closeRequested = false;
let updates, updateTimer, updatePreparing = false, installApproved = false, updateRequestId='';
let explicitQuit = false;
let closeToTray=false, trayAction='compose', newNoteCloseAfterPublish=false, preferencesFile='';
let preferencesWrites=Promise.resolve();
let pendingNoteLink=findNoteLink(process.argv), noteLinkReady=false;
function updateClientPreferences(patch){
 const pending=preferencesWrites.then(async()=>{const next={closeToTray,trayAction,newNoteCloseAfterPublish,...patch};await atomicWrite(preferencesFile,JSON.stringify(next,null,2));closeToTray=next.closeToTray;trayAction=next.trayAction;newNoteCloseAfterPublish=next.newNoteCloseAfterPublish===true;return next;});
 preferencesWrites=pending.catch(()=>{});return pending;
}

let reviewTimer=null,installOrigin=null;
// Set the profile before Chromium and its single-instance lock initialize.
const appDataDirectory = app.getPath('appData');
let userDirectory;
try {
  if (app.isPackaged && (process.env.FOMO_ISOLATED_TEST === '1' || process.env.MEMOFLOW_DATA_DIR ||
      process.env.WRITEOOM_DEV_PREVIEW === '1' || process.argv.includes('--self-test'))) {
    throw Error('隔离开发与测试入口需要源码版 Electron。');
  }
  userDirectory = app.isPackaged ? path.join(appDataDirectory, 'Fomo') : developmentProfile({
    appData: appDataDirectory,
    project: app.getAppPath(),
    configuredDirectory: process.env.MEMOFLOW_DATA_DIR
  });
} catch (error) {
  console.error(error.message);
  app.exit(1);
  return;
}
if (app.isPackaged) {
  const migration = migrateLegacyProfile({ appData: appDataDirectory, target: userDirectory, legacyNames: ['WriteBoom', 'Memo Flow'] });
  userDirectory = migration.directory;
  if (migration.error) console.error('Fomo 数据迁移失败，继续使用旧目录：' + migration.error.message);
  const cryptMigration = adoptLegacyCryptKey({ appData: appDataDirectory, target: userDirectory, legacyNames: ['WriteBoom', 'Memo Flow'] });
  if (cryptMigration.error) console.error('Fomo API Key 加密配置迁移失败：' + cryptMigration.error.message);
}
app.setPath('userData', userDirectory);
preferencesFile=path.join(userDirectory,'preferences.json');
const aiSettings=new AiSettings(path.join(userDirectory,'ai-settings.json'));
// Isolated regression profiles must not contend with one another or with a
// developer's open Fomo window when release checks run back to back.
const locked = process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE === '1' ? true : app.requestSingleInstanceLock();
if (!locked) app.quit();
else {
  app.setAppUserModelId('com.tanyaoo.fomo');
  app.on('second-instance', (_event, argv) => { const link=findNoteLink(argv); if(link.matched){pendingNoteLink=link;handleNoteLink(link);}else showMainWindow(); });
  app.on('open-url', (event,url) => { event.preventDefault(); const link=parseNoteLink(url); if(link.matched){pendingNoteLink=link;handleNoteLink(link);} });
  app.on('activate', () => showMainWindow());
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.whenReady().then(start).catch(error => { dialog.showErrorBox('Fomo 启动失败', error.message); app.quit(); });
}

function scheduleReviewNotification(settings) {
  if (reviewTimer) { clearTimeout(reviewTimer); reviewTimer = null; }
  if (!settings || settings.enabled !== true || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(settings.at || ''))) return;
  const [hour, minute] = String(settings.at).split(':').map(Number);
  const now = new Date();
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  reviewTimer = setTimeout(() => {
    try {
      if (Notification.isSupported()) {
        const notification = new Notification({ title: 'Fomo 每日回顾', body: '花几分钟回看今天以前记录的想法。', silent: false });
        notification.on('click', () => {
          if (!window || window.isDestroyed()) return;
          if (window.isMinimized()) window.restore();
          window.show(); window.focus();
          window.webContents.send('desktop:open-review');
        });
        notification.show();
      }
    } catch (error) { console.error('每日回顾提醒失败', error); }
    scheduleReviewNotification(settings);
  }, Math.min(next.getTime() - now.getTime(), 2147483647));
}

function focusEditor() {
  if (changingLocation) return;
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show(); window.focus();
  window.webContents.send('desktop:focus-editor');
}
function showMainWindow(){
  if(!window||window.isDestroyed())return false;
  if(window.isMinimized())window.restore();
  window.show();window.focus();
  window.webContents.send('desktop:show-main');
  return true;
}
function handleNoteLink(link){
  if(!link?.matched||!window||window.isDestroyed()||!noteLinkReady){pendingNoteLink=link;return false;}
  pendingNoteLink=null;showMainWindow();
  console.log('打开笔记链接：'+(link.id||'无效'));
  if(link.id)window.webContents.send('desktop:open-memo',link.id);
  else window.webContents.send('desktop:open-note-link-error');
  return true;
}
function handle(channel, callback) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url !== HOME) throw Error('拒绝非应用窗口的请求');
    return callback(...args);
  });
}
async function start() {
  if(app.isPackaged)for(const scheme of NOTE_SCHEMES){try{app.setAsDefaultProtocolClient(scheme);}catch(error){console.error('注册笔记链接失败：'+error.message);}}
  await fs.mkdir(userDirectory, { recursive: true });
  installOrigin=await installationOrigin({directory:userDirectory,executablePath:app.isPackaged?process.execPath:null});
  try{const p=JSON.parse(await fs.readFile(preferencesFile,'utf8'));closeToTray=p.closeToTray===true;if(['compose','main','none'].includes(p.trayAction))trayAction=p.trayAction;else if(p.trayAction==='agent')trayAction='main';newNoteCloseAfterPublish=p.newNoteCloseAfterPublish===true;}catch{}
  location = new StorageLocation(userDirectory, app.isPackaged ? {} : {
    validateDirectory: directory => validateDevelopmentDirectory(appDataDirectory, directory)
  });
  store = await location.open();
  if (!app.isPackaged && process.argv.includes('--self-test')) {
    dialog.showOpenDialog = async () => {
      // Use a sibling of the isolated profile, like a user's separate documents folder.
      const selected = path.join(path.dirname(userDirectory), path.basename(userDirectory) + '-custom-notes');
      await fs.mkdir(selected, { recursive: true });
      return { canceled: false, filePaths: [selected] };
    };
  }
  const serveApp = async request => {
    const url = new URL(request.url);
    const file = decodeURIComponent(url.pathname).slice(1);
    if (url.host !== 'app' || !['index.html','core.js','store.js','tag-sidebar.js','notion-icons.js','emoji-list.js','export.js','app.js','style.css','classic.css','reference.css','fidelity.css','sidebar.css','numbers-font.css','ui-font.css','HarmonyOS_Sans_SC_Regular.ttf','HarmonyOS_Sans_SC_Light.ttf','HarmonyOS_Sans_SC_Bold.ttf','SourceHanSansCN-Regular.otf','signature-latin.ttf','signature-aa-preview.ttf','cards.css','share.css','image-lightbox.css','image-lightbox.js','accent-theme.css','tonal-surfaces.css','accent-theme.js','editor.js','editor-tags.js','icons.js','classic.js','markup.js','interactions.js','note.html','note.js','note-window.css','long-writing.css'].includes(file)) return new Response('Not found', { status: 404 });
    const response = await net.fetch(pathToFileURL(path.join(app.getAppPath(), 'dist', file)).toString());
    if (!file.endsWith('.html')) return response;
    const version = encodeURIComponent(app.getVersion());
    const body = (await response.text()).replace(/(\b(?:src|href)=")([^"]+\.(?:js|css))(")/g, `$1$2?v=${version}$3`);
    return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  };
  protocol.handle('fomo', serveApp);
  protocol.handle('writeboom', serveApp);
  protocol.handle('memo-flow', serveApp);
  // Custom-scheme assets can survive an in-place update in Chromium's cache.
  // Clear the old renderer cache before loading the new app bundle.
  try { await session.defaultSession.clearCache(); } catch {}
  try { await session.defaultSession.clearCodeCaches({ urls: [] }); } catch {}
  session.defaultSession.setPermissionRequestHandler((contents, permission, done) => done(contents === window?.webContents && contents.getURL() === HOME && permission === 'clipboard-sanitized-write'));
  session.defaultSession.setPermissionCheckHandler((contents, permission) => contents === window?.webContents && contents.getURL() === HOME && permission === 'clipboard-sanitized-write');
  session.defaultSession.webRequest.onHeadersReceived((details, done) => {
    const headers = {
      ...details.responseHeaders,
      'Content-Security-Policy': ["default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'"]
    };
    if (/^(?:memo-flow|fomo|writeboom):/i.test(details.url)) {
      headers['Cache-Control'] = ['no-store, no-cache, must-revalidate'];
      headers.Pragma = ['no-cache'];
      headers.Expires = ['0'];
    }
    done({ responseHeaders: headers });
  });
  let savedWindow;
  try { savedWindow = JSON.parse(await fs.readFile(path.join(userDirectory, 'window.json'), 'utf8')); } catch {}
  const primaryArea = screen.getPrimaryDisplay().workArea;
  let windowWidth = Math.min(primaryArea.width, Math.max(400, Number(savedWindow?.width) || 1208));
  let windowHeight = Math.max(650, Math.min(primaryArea.height, Number(savedWindow?.height) || 900));
  let windowX = Number.isFinite(savedWindow?.x) ? Math.round(savedWindow.x) : undefined;
  let windowY = Number.isFinite(savedWindow?.y) ? Math.round(savedWindow.y) : undefined;
  let windowArea = primaryArea;
  if (windowX !== undefined && windowY !== undefined) {
    windowArea = screen.getDisplayMatching({ x: windowX, y: windowY, width: windowWidth, height: windowHeight }).workArea;
    windowWidth = Math.min(windowWidth, windowArea.width);
    windowHeight = Math.min(windowHeight, windowArea.height);
    windowX = Math.min(Math.max(windowX, windowArea.x), windowArea.x + windowArea.width - 200);
    windowY = Math.min(Math.max(windowY, windowArea.y), windowArea.y + windowArea.height - 100);
  } else {
    windowX = undefined; windowY = undefined;
  }
  window = new BrowserWindow({ width: windowWidth, height: windowHeight, ...(windowX !== undefined && windowY !== undefined ? { x: windowX, y: windowY } : {}),
    minWidth: 400, minHeight: 600, title: 'Fomo', backgroundColor: '#fafafa', show: false,
    ...(process.platform === 'win32' ? {titleBarStyle:'hidden',titleBarOverlay:{color:'#fcfbf6',symbolColor:'#353535',height:32}} : {}),
    autoHideMenuBar: true, icon: path.join(__dirname, 'assets/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: !(!app.isPackaged && process.argv.includes('--self-test')) }
  });
  installEditContextMenu(window);
  const windowFile = path.join(userDirectory, 'window.json');
  let windowSaveTimer;
  const currentWindowState = () => {
    if (!window || window.isDestroyed()) return null;
    return { ...window.getNormalBounds(), maximized: window.isMaximized() };
  };
  const writeWindowState = () => {
    const state = currentWindowState();
    return state ? atomicWrite(windowFile, JSON.stringify(state)).catch(() => {}) : Promise.resolve();
  };
  const scheduleWindowState = () => {
    clearTimeout(windowSaveTimer);
    windowSaveTimer = setTimeout(() => { windowSaveTimer = null; writeWindowState(); }, 350);
  };
  for (const event of ['resize', 'move', 'maximize', 'unmaximize']) window.on(event, scheduleWindowState);
  if (savedWindow?.maximized === true) window.maximize();
  const zoomBy = delta => {
    const current = window.webContents.getZoomLevel();
    window.webContents.setZoomLevel(Math.max(-5, Math.min(5, current + delta)));
  };
  // Windows reports Ctrl++ as Ctrl+Shift+= (key '+') and Ctrl+= as key '='.
  // Handle both here because Electron's default zoomIn accelerator only matches Plus.
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !input.control || input.alt || input.meta) return;
    const key = input.key;
    if (key === '+' || key === '=' || key === 'Add') { event.preventDefault(); zoomBy(0.5); }
    else if (key === '-' || key === 'Subtract') { event.preventDefault(); zoomBy(-0.5); }
    else if (key === '0') { event.preventDefault(); window.webContents.setZoomLevel(0); }
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => { if (url !== HOME) event.preventDefault(); });
  window.webContents.on('will-attach-webview', event => event.preventDefault());
  noteWindows=new NoteWindows({root:app.getAppPath(),getStore:()=>store,getComposeBounds:()=>composeWindow.defaultBounds(),onCompose:(bounds,initial)=>composeWindow.newWindow(bounds,initial),onOpenWritingDraft:(id,bounds)=>composeWindow.openWritingDraft(id,bounds),onSaved:id=>{if(window&&!window.isDestroyed())window.webContents.send('desktop:note-saved',id);},onEdit:id=>{if(window.isMinimized())window.restore();window.show();window.focus();window.webContents.send('desktop:open-memo',id);}});
  const composeWindow=new ComposeWindow({root:app.getAppPath(),getStore:()=>{if(changingLocation||closeRequested||updatePreparing||installApproved||allowClose)throw Error('请等待当前操作结束');return store;},canOpen:()=>!changingLocation&&!closeRequested&&!updatePreparing&&!installApproved&&!allowClose,boundsFile:path.join(userDirectory,'compose-window.json'),getNewNoteCloseAfterPublish:()=>newNoteCloseAfterPublish,onShowPublished:(id,bounds)=>noteWindows.open(id,false,bounds),onSaved:id=>{noteWindows.notify();if(window&&!window.isDestroyed())window.webContents.send('desktop:note-saved',id);}});
  // The independent writing profile is shared by trusted native writing hosts.
  const writingHosts=()=>[...composeWindow.sessions,...noteWindows.windows.values()].map(entry=>entry.window).filter(win=>win&&!win.isDestroyed());
  const writingDisplay=require('./writing-display.cjs').createWritingDisplay(path.join(userDirectory,'writing-display.json'),value=>{
    for(const host of writingHosts())host.webContents.send('writing:display-changed',value);
  });
  const authorizeWritingDisplay=event=>{
    const host=writingHosts().find(win=>win.webContents===event.sender);
    if(!host||event.senderFrame!==host.webContents.mainFrame)throw Error('拒绝非文稿窗口请求');
  };
  ipcMain.handle('writing:clipboard-image',(event,url)=>{if(!(event.sender===window.webContents&&event.senderFrame===window.webContents.mainFrame))authorizeWritingDisplay(event);return require('./clipboard-image.cjs').download(url);});
  const writingAI=require('./writing-ai.cjs').createWritingAI(path.join(userDirectory,'writing-ai-skills.json'),aiSettings);
  ipcMain.handle('writing:ai-info',event=>{authorizeWritingDisplay(event);return writingAI.info();});
  ipcMain.handle('writing:ai-save-skill',(event,payload)=>{authorizeWritingDisplay(event);return writingAI.saveSkill(payload);});
  ipcMain.handle('writing:ai-remove-skill',(event,id)=>{authorizeWritingDisplay(event);return writingAI.removeSkill(id);});
  ipcMain.handle('writing:ai-preview',async(event,payload)=>{
    authorizeWritingDisplay(event);const sender=event.sender,owner=sender.id;
    const cancel=()=>writingAI.cancel(owner);sender.once('destroyed',cancel);
    try{return await writingAI.preview(owner,payload);}finally{if(!sender.isDestroyed())sender.removeListener('destroyed',cancel);}
  });
  ipcMain.handle('writing:ai-cancel',event=>{authorizeWritingDisplay(event);return writingAI.cancel(event.sender.id);});
  ipcMain.handle('writing:display-get',(event,legacy)=>{authorizeWritingDisplay(event);return writingDisplay.get(legacy);});
  ipcMain.handle('writing:display-update',(event,patch)=>{authorizeWritingDisplay(event);return writingDisplay.update(patch);});
  const local=require('./local-window.cjs').createLocalWorkspace({
    profile:userDirectory,dataDir:()=>store.directory,hosts:()=>[...composeWindow.sessions,...noteWindows.windows.values()],
    canOpen:()=>!changingLocation&&!closeRequested&&!updatePreparing&&!installApproved&&!allowClose,
    newHost:async()=>{
      const existing=new Set(composeWindow.sessions);
      await composeWindow.newWindow(null,{});
      return [...composeWindow.sessions].find(session=>!existing.has(session))?.window;
    }
  });
  handle('desktop:local-search',query=>local.search(query));
  handle('desktop:local-open-result',id=>local.openResult(id));
  handle('local:launch',()=>local.open());
  const devWatchers = [];
  if (!app.isPackaged && process.env.WRITEOOM_DEV_PREVIEW === '1') {
    let reloadTimer = null, srcTimer = null, building = false, rebuildPending = false, previewClosed = false;
    const reload = () => {
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        if (previewClosed) return;
        for(const target of BrowserWindow.getAllWindows()){
          if(target.isDestroyed())continue;
          const url=target.webContents.getURL();
          if(/\/(?:compose|note)\.html(?:[?#]|$)/.test(url))target.webContents.send('dev-preview:reload');
          else if(target===window)target.webContents.reloadIgnoringCache();
        }
      }, 180);
    };
    const rebuild = () => {
      clearTimeout(srcTimer);
      srcTimer = setTimeout(() => {
        if (previewClosed) return;
        if (building) { rebuildPending = true; return; }
        building = true;
        const child = spawn(process.execPath, [path.join(app.getAppPath(), 'scripts/build-editor.cjs')], {
          cwd: app.getAppPath(), stdio: 'inherit',
          env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
        });
        const finish = code => {
          building = false;
          if (previewClosed) return;
          if (rebuildPending) { rebuildPending = false; rebuild(); }
          else if (code === 0) reload();
          else console.error('开发预览构建失败，请检查上面的错误。');
        };
        child.once('error', error => { console.error('开发预览构建无法启动：' + error.message); finish(1); });
        child.once('exit', finish);
      }, 320);
    };
    try {
      devWatchers.push(fsSync.watch(path.join(app.getAppPath(), 'dist'), { recursive: true }, () => { if (!building) reload(); }));
      devWatchers.push(fsSync.watch(path.join(app.getAppPath(), 'src'), { recursive: true }, rebuild));
      let backendNoticeShown=false;
      devWatchers.push(fsSync.watch(path.join(app.getAppPath(), 'desktop'), { recursive: true }, (_event, filename) => {
        if(previewClosed||backendNoticeShown||!filename||!filename.endsWith('.cjs'))return;
        backendNoticeShown=true;
        dialog.showMessageBox(window,{type:'info',title:'开发版后台已更新',message:'后台代码已更改，需要退出并重新打开开发版才能生效。',detail:'请先保存或关闭编辑窗口，再从托盘菜单退出 Fomo。界面热刷新不会更新后台功能。'}).catch(error=>console.error(error));
      }));
    } catch (error) {
      console.error('开发预览监听失败：' + error.message);
    }
    window.once('closed',()=>{previewClosed=true;clearTimeout(reloadTimer);clearTimeout(srcTimer);});
  }
  window.once('closed',()=>{clearTimeout(windowSaveTimer);windowSaveTimer=null;devWatchers.forEach(watcher=>watcher.close());composeWindow.closeAll();noteWindows.close();});
  window.on('close', event => {
    if (closeToTray && !explicitQuit && !allowClose && !changingLocation) { event.preventDefault(); window.hide(); return; }
    if (updatePreparing) { event.preventDefault(); return; }
    if (allowClose) return;
    if(local.isOpen()){event.preventDefault();explicitQuit=false;void local.open();void dialog.showMessageBox(window,{message:'请先关闭正在编辑的本地文件，再退出 Fomo。'});return;}
    event.preventDefault();
    if (changingLocation) return;
    if (!closeRequested) { closeRequested = true; window.webContents.send('desktop:prepare-close'); }
  });
  const { NsisUpdater } = require('./updater-runtime.cjs');
  const updater = new NsisUpdater();
  updater.installDirectory = path.dirname(app.getPath('exe'));
  const testUpdates = !app.isPackaged && process.argv.includes('--self-test') && process.env.MEMOFLOW_TEST_PHASE === 'updates';
  updates = new Updates({ updater, directory: userDirectory, version: app.getVersion(), enabled: (app.isPackaged && process.platform === 'win32') || testUpdates, notify: value => {
    if (!window.isDestroyed()) window.webContents.send('desktop:update-state', value);
    if (value.phase === 'error' && installApproved) { installApproved = false; allowClose = false; if(!window.isDestroyed())window.webContents.send('desktop:update-aborted'); }
  } });
  await updates.init();
  if (testUpdates) await require('../scripts/update-fixture.cjs')({updater,userDirectory});
  handle('desktop:update-status', () => updates.status());
  handle('desktop:update-check', () => updates.check());
  handle('desktop:update-download', () => updates.download());
  handle('desktop:update-preference', auto => updates.preference(auto));
  const prepareUpdate = () => {
    if (noteWindows.hasPendingEdits()) throw Error('请先保存或取消独立笔记窗口中的修改，再安装更新');
    if (local.isOpen()) throw Error('请先关闭正在编辑的本地文件');
    if ((composeWindow.hasOpenWindows())) throw Error('请先保存并关闭新建笔记窗口，再安装更新');
    if (changingLocation || closeRequested || updatePreparing || installApproved) throw Error('请等待当前操作结束');
    updates.prepare(); updatePreparing = true;
    const requestId=updateRequestId=require('node:crypto').randomUUID();
    window.webContents.send('desktop:prepare-update',requestId);
    updateTimer = setTimeout(() => { if(updateRequestId!==requestId)return;updateRequestId='';updatePreparing = false; updates.cancelPrepare(); window.webContents.send('desktop:update-aborted'); }, 30000);
    return updates.status();
  };
  handle('desktop:update-install', prepareUpdate);
  handle('desktop:update-prepared', async (ok,requestId) => {
    if (!updatePreparing||requestId!==updateRequestId) return false;
    updateRequestId='';
    clearTimeout(updateTimer);
    if (ok !== true) { updatePreparing = false; updates.cancelPrepare(); window.webContents.send('desktop:update-aborted'); return false; }
    try {
      await store.tail;
      if (noteWindows.hasPendingEdits()) throw Error('独立笔记窗口仍有未保存的修改');
      if (local.isOpen()) throw Error('请先关闭正在编辑的本地文件');
      if ((composeWindow.hasOpenWindows())) throw Error('新建笔记窗口仍在打开');
      clearTimeout(windowSaveTimer); windowSaveTimer = null;
      await writeWindowState();
      if (local.isOpen()) throw Error('请先关闭正在编辑的本地文件');
      if ((composeWindow.hasOpenWindows())) throw Error('新建笔记窗口仍在打开');
      updatePreparing = false; installApproved = true; allowClose = true;
      updates.install();
      if (updates.status().phase === 'error') { installApproved = false; allowClose = false; window.webContents.send('desktop:update-aborted'); }
      return true;
    } catch {
      updatePreparing = false; installApproved = false; allowClose = false; updates.cancelPrepare(); window.webContents.send('desktop:update-aborted'); return false;
    }
  });
  handle('desktop:finish-close', async ok => {
    closeRequested = false;
    if (ok!==true) { explicitQuit=false; await dialog.showMessageBox(window, { type: 'warning', title: '草稿尚未安全保存', message: '请先保存笔记或复制输入内容，再关闭应用。' }); return; }
    if (noteWindows.hasPendingEdits()) { explicitQuit=false; await dialog.showMessageBox(window, { type: 'warning', title: '独立笔记尚未保存', message: '请先保存或取消独立笔记窗口中的修改，再退出应用。' });noteWindows.focusPending();return false; }
    if ((composeWindow.hasOpenWindows())) { explicitQuit=false; await dialog.showMessageBox(window, { type: 'warning', title: '新建笔记窗口仍在打开', message: '请先保存并关闭新建笔记窗口，再退出应用。' });composeWindow.focusOpenWindow();return false; }
    clearTimeout(windowSaveTimer); windowSaveTimer = null;
    await store.tail;
    await writeWindowState();
    if ((composeWindow.hasOpenWindows())) { explicitQuit=false; await dialog.showMessageBox(window, { type: 'warning', title: '新建笔记窗口仍在打开', message: '请先保存并关闭新建笔记窗口，再退出应用。' }); composeWindow.focusOpenWindow(); return false; }
    allowClose = true; window.close();
  });
  const accessStore = callback => { if (changingLocation) throw Error('正在迁移数据，请稍候'); if(installApproved)throw Error('正在安装更新，请稍候'); return callback(store); };
  handle('desktop:installation-origin',()=>installOrigin);
  handle('memo:init', () => accessStore(current => current.init({migrateMemoIds:!(!app.isPackaged&&process.env.MEMOFLOW_SKIP_ID_MIGRATION==='1')})));
  handle('memo:save', async (base, desired) => {const saved=await accessStore(current => current.save(base, desired));noteWindows.notify();composeWindow.notifyPreferences();return saved;});
  handle('memo:theme', async theme=>{const saved=await accessStore(current=>current.setTheme(theme));noteWindows.notify();composeWindow.notifyPreferences();return saved;});
  handle('memo:accent-theme', async theme=>{const saved=await accessStore(current=>current.setAccentTheme(theme));noteWindows.notify();composeWindow.notifyPreferences();return saved;});
  handle('desktop:new-document',payload=>composeWindow.newWindow(null,payload||{}));
  handle('desktop:expand-writing',(id,draft)=>noteWindows.open(id,false,null,null,{draft}));
  handle('desktop:resume-local',id=>local.resume(id));
  handle('desktop:discard-writing-draft',async(kind,id,token)=>{
    if(changingLocation||closeRequested||updatePreparing||installApproved)throw Error('请等待当前操作结束');
    if(kind==='local')return local.discardRecovery(id,token);
    if(kind==='compose'&&(composeWindow.creating||[...composeWindow.sessions].some(session=>(session.sessionId||'')===id&&(session.opening||session.detaching||session.window&&!session.window.isDestroyed()))))throw Error('草稿正在编辑，请先关闭对应窗口');
    if(kind==='note'&&[...noteWindows.windows.values()].some(entry=>entry.id===id&&!entry.window.isDestroyed()))throw Error('草稿正在编辑，请先关闭对应窗口');
    return accessStore(current=>require('./writing-library.cjs').discardWritingDraft(current,kind,id,token));
  });
  handle('desktop:writing-drafts',async(query,limit)=>{
    const result=await require('./writing-library.cjs').listWriting(store,'drafts',query,limit);
    if(query&&!limit)return result;
    try{
      const files=(await local.recovery()).filter(r=>!query||r.title.toLowerCase().includes(query.toLowerCase()));
      result.rows.push(...files);
      result.rows.sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated));
      if(limit)result.total+=files.length;
    }catch{result.failed++;}
    return result;
  });
  handle('desktop:resume-writing',id=>composeWindow.openWritingDraft(id,null));
  handle('desktop:open-note',(id,floating)=>noteWindows.open(id,floating));
  handle('desktop:detach-composer',payload=>composeWindow.detachDraft(payload));
  handle('desktop:set-titlebar-theme',(dark,dimmed=false,imagePreview=false)=>{if(typeof dark!=='boolean'||typeof dimmed!=='boolean'||typeof imagePreview!=='boolean')throw Error('窗口主题参数无效');if(process.platform==='win32')window.setTitleBarOverlay({color:imagePreview?(dark?'#080808':'#6a6967'):dimmed?(dark?'#0b0b0b':'#979693'):(dark?'#121212':'#fcfbf6'),symbolColor:dimmed?(dark?'#777777':'#666562'):(dark?'#d4d4d4':'#353535'),height:32});});
  handle('desktop:set-close-to-tray',async value=>{return (await updateClientPreferences({closeToTray:value===true})).closeToTray;});
  handle('desktop:set-tray-action',async value=>{if(!['compose','main','none'].includes(value))throw Error('托盘操作无效');return (await updateClientPreferences({trayAction:value})).trayAction;});
  handle('desktop:set-new-note-close-after-publish',async value=>{if(typeof value!=='boolean')throw Error('新建笔记窗口行为无效');return (await updateClientPreferences({newNoteCloseAfterPublish:value})).newNoteCloseAfterPublish;});
  handle('desktop:set-auto-launch',enabled=>{if(!app.isPackaged||process.platform!=='win32')throw Error('开机自启仅安装版 Windows 应用可设置');if(typeof enabled!=='boolean')throw Error('开机自启参数无效');app.setLoginItemSettings({openAtLogin:enabled,path:process.execPath});const actual=app.getLoginItemSettings({path:process.execPath}).openAtLogin;if(actual!==enabled)throw Error('系统未接受开机自启设置');return actual;});
  handle('ai:get-settings',()=>aiSettings.publicSettings());
  handle('ai:save-settings',payload=>aiSettings.save(payload));
  handle('ai:test',payload=>aiSettings.test(payload));
  handle('memo:import-backup',options=>importBackup(window,options));
  handle('ai:complete',payload=>aiSettings.complete(payload));
  ipcMain.handle('ai:cancel',(event,requestId)=>{
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url !== HOME) throw Error('forbidden');
    return aiSettings.cancel(requestId);
  });
  ipcMain.handle('ai:cancel-stream',event=>{
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url !== HOME) throw Error('forbidden');
    return aiSettings.cancelLatest();
  });
  ipcMain.handle('ai:stream', async (event, payload) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url !== HOME) throw Error('forbidden');
    const requestId = typeof payload?.requestId === 'string' ? payload.requestId : '';
    return aiSettings.stream(payload, delta => { if (requestId) event.sender.send('ai:stream:chunk', { requestId, delta }); });
  });
  ipcMain.handle('ai:agent', async (event, payload) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url !== HOME) throw Error('forbidden');
    const requestId = typeof payload?.requestId === 'string' ? payload.requestId : '';
    return runAgent(aiSettings, payload, async query => {
      const state = await accessStore(current => current.readState());
      return MemoCore.semanticSearch(state.memos, query, {limit:5}).map(({memo})=>({id:memo.id,created:memo.created,content:String(memo.content||'').slice(0,1000)}));
    }, value => { if(requestId && !event.sender.isDestroyed()) event.sender.send('ai:agent:event', {requestId,...value}); }, async question => {
      const state=await accessStore(current=>current.readState());return buildLibraryContext(state.memos,question);
    });
  });
  handle('desktop:schedule-review', settings => { scheduleReviewNotification(settings); return true; });
  handle('memo:read', () => accessStore(current => current.readState()));
  handle('memo:draft', value => accessStore(current => current.draft(value)));
  handle('memo:read-draft', () => accessStore(current => current.readDraft()));
  handle('ai:read-conversations', () => accessStore(current => current.readAiConversations()));
  handle('ai:save-conversations', value => accessStore(current => current.saveAiConversations(value)));
  handle('desktop:backup-info', () => accessStore(current => current.backupInfo()));
  handle('desktop:backup-configure', value => accessStore(current => current.configureBackups(value)));
  handle('desktop:backup-now', () => accessStore(current => current.backupNow()));
  handle('desktop:backup-preview', id => accessStore(current => current.previewBackup(id)));
  handle('desktop:backup-preview-compose-draft', id => accessStore(current => current.previewComposeDraftBackup(id)));
  handle('desktop:backup-restore-compose-draft', async request => {
    if(changingLocation||closeRequested||updatePreparing||installApproved)throw Error('请等待当前操作结束');
    if(local.isOpen())throw Error('请先关闭正在编辑的本地文件');
    if(composeWindow.hasOpenWindows())throw Error('请先关闭新建笔记窗口');
    changingLocation=true;try{return await store.restoreComposeDraftBackup(request);}finally{changingLocation=false;}
  });
  handle('desktop:backup-delete', id => accessStore(current => current.deleteBackup(id)));
  handle('desktop:backup-restore-ai-conversations', request => accessStore(current => current.restoreAiConversationBackup(request)));
  handle('desktop:backup-restore', async request => { const result=await accessStore(current => current.restoreBackup(request));noteWindows.notify();composeWindow.notifyPreferences();return result; });
  handle('memo:purge', async ids => { const next=await accessStore(current => current.purge(ids));noteWindows.notify();return next; });
  handle('desktop:storage-info', () => accessStore(current => current.storageInfo()));
  handle('desktop:cleanup-attachments', names => accessStore(current => current.cleanupAttachments(names)));
  handle('desktop:attachment-info', () => accessStore(current => current.attachmentInfo()));
  const backupTimer=setInterval(()=>{if(!changingLocation&&!updatePreparing&&!installApproved)store.autoBackup().catch(()=>{});},60000);
  window.once('closed',()=>clearInterval(backupTimer));
  handle('desktop:change-data', async () => {
    if(local.isOpen())throw Error('请先关闭正在编辑的本地文件');
    if (composeWindow.hasOpenWindows()) throw Error('请先保存并关闭新建笔记窗口');
    if (changingLocation || closeRequested || updatePreparing || installApproved) throw Error('请等待当前操作结束');
    changingLocation = true;
    try {
      const selected = await dialog.showOpenDialog(window, { title: '选择专用空文件夹，现有笔记将自动复制到这里', defaultPath: store.directory, properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'] });
      if (selected.canceled || !selected.filePaths?.length) return { changed: false, directory: store.directory };
      const result = await location.moveTo(selected.filePaths[0]);
      store = location.store;
      return result;
    } finally { changingLocation = false; }
  });
  handle('desktop:info', async () => {
    let lastBackup = '';
    try { lastBackup = JSON.parse(await fs.readFile(path.join(userDirectory, 'backup-history.json'), 'utf8')).lastBackup || ''; } catch {}
    return { version: app.getVersion(), build: readBuildIdentity(), directory: store.directory, warning: store.warning, repository: REPOSITORY, lastBackup, closeToTray, trayAction, newNoteCloseAfterPublish, autoLaunchSupported:app.isPackaged&&process.platform==='win32',autoLaunch:app.isPackaged&&process.platform==='win32'?app.getLoginItemSettings({path:process.execPath}).openAtLogin:false };
  });
  handle('desktop:fonts', installedFontFamilies);
  handle('desktop:open-data', async () => { const error = await shell.openPath(store.directory); if (error) throw Error(error); });
  handle('desktop:releases', () => shell.openExternal(RELEASES));
  handle('desktop:share-image', request => require('./share-images.cjs').shareImage(window,request));
  handle('desktop:export', async (name, content) => {
    // Accept Unicode document titles while keeping the suggested name a
    // single safe Windows filename. The destination is always user-chosen.
    const match=typeof name==='string'&&name.length<=300&&!/[\x00-\x1f\x7f<>:"/\\|?*]/.test(name)&&/^(.+)\.(json|md|html|csv)$/iu.exec(name);
    if(!match||typeof content!=='string')throw Error('导出参数无效');
    let stem=[...match[1]].slice(0,120).join('').trim().replace(/[. ]+$/u,'')||'Fomo';
    if(/^(?:con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(stem))stem='_'+stem;
    const extension=match[2].toLowerCase(),filename=stem+'.'+extension;
    const selected = await dialog.showSaveDialog(window, { title: extension==='json'?'导出笔记备份':'导出文件', defaultPath: path.join(app.getPath('documents'), filename) });
    if (selected.canceled) return false;
    await atomicWrite(selected.filePath, content);
    if (extension==='json') await atomicWrite(path.join(userDirectory, 'backup-history.json'), JSON.stringify({ lastBackup: new Date().toISOString() })).catch(() => {});
    return true;
  });
  const menu = Menu.buildFromTemplate([
    { label: '笔记', submenu: [{ label: '开始记录', accelerator: 'CmdOrCtrl+Alt+N', click: focusEditor }, { label: '设置与备份', click: () => window.webContents.send('desktop:settings') }, { type: 'separator' }, { label: '退出', accelerator: 'Alt+F4', click: () => window.close() }] },
    { label: '编辑', submenu: [{ label: '撤销', accelerator: 'CmdOrCtrl+Z', click: () => window.webContents.send('desktop:editor-command','undo') }, { label: '重做', accelerator: 'CmdOrCtrl+Shift+Z', click: () => window.webContents.send('desktop:editor-command','redo') }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: '视图', submenu: [{ label: '实际大小', accelerator: 'CmdOrCtrl+0', click: () => window.webContents.setZoomLevel(0) }, { label: '放大', accelerator: 'CmdOrCtrl+=', click: () => zoomBy(0.5) }, { label: '缩小', accelerator: 'CmdOrCtrl+-', click: () => zoomBy(-0.5) }, { role: 'togglefullscreen' }] },
    { label: '帮助', submenu: [{ label: '打开本地数据目录', click: () => shell.openPath(store.directory) }, { label: '检查更新', click: () => { window.webContents.send('desktop:show-updates'); updates.check(); } }, { label: '下载新版 / GitHub Releases', click: () => shell.openExternal(RELEASES) }, { label: '关于 Fomo ' + app.getVersion(), click: () => dialog.showMessageBox(window, { title: 'Fomo', message: 'Fomo ' + app.getVersion(), detail: '独立的本地笔记应用。当前版本支持本地保存和 Markdown 副本。' }) }] }
  ]);
  Menu.setApplicationMenu(menu);
  const icon = nativeImage.createFromPath(path.join(__dirname, 'assets/icon.png'));
  tray = new Tray(icon.resize({ width: 20, height: 20 }));
  tray.setToolTip('Fomo · Ctrl+Shift+N 新建笔记');
  const showMain=()=>showMainWindow();
  const openSettings=()=>{showMain();window.webContents.send('desktop:settings');};
  const quitApp=()=>{explicitQuit=true;if(window&&!window.isDestroyed())window.close();else app.quit();};
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '本地 Markdown', click: () => local.open().catch(error=>dialog.showErrorBox('无法打开本地写作',error.message)) },
    { label: '文稿库', click: () => {showMain();window.webContents.send('desktop:show-documents');} },
    { label: '新建文稿', click: () => composeWindow.newWindow(null,{}).catch(error=>dialog.showErrorBox('无法新建文稿',error.message)) },
    { label: '新建笔记', accelerator: 'Ctrl+Shift+N', click: () => composeWindow.open() },
    { label: '打开主界面', accelerator: 'Ctrl+Shift+O', click: showMain },
    { label: '偏好设置', accelerator: 'Ctrl+,', click: openSettings },
    { type: 'separator' },
    { label: '退出', accelerator: 'Ctrl+Q', click: quitApp }
  ]));
  tray.on('click', () => {if(trayAction==='compose')composeWindow.toggle();else if(trayAction==='main')showMain();});
  for (const [accelerator,action] of [['CommandOrControl+Shift+N',()=>composeWindow.open()],['CommandOrControl+Shift+O',showMain],['CommandOrControl+,',openSettings],['CommandOrControl+Q',quitApp],['CommandOrControl+Alt+N',focusEditor]]) {
    try { globalShortcut.register(accelerator,action); } catch {}
  }
  window.once('ready-to-show', () => { window.show(); });
  await window.loadURL(HOME);
  noteLinkReady=true;
  if(pendingNoteLink?.matched){const link=pendingNoteLink;pendingNoteLink=null;handleNoteLink(link);}
  if (app.isPackaged) {
    const initial = setTimeout(() => { if (updates.status().auto) updates.check(); }, 15000);
    const recurring = setInterval(() => { if (updates.status().auto) updates.check(); }, 6 * 60 * 60 * 1000);
    window.once('closed', () => { clearTimeout(initial); clearInterval(recurring); clearTimeout(updateTimer); });
  }
  if (!app.isPackaged && process.argv.includes('--self-test')) {
    require('../scripts/smoke-window.cjs')({ app, window, getStore: () => store, userDirectory, quitApp }).catch(error => { console.error(error); app.exit(1); });
  }
}
