'use strict';
if (process.argv.includes('--fomo-dev-preview')) process.env.WRITEOOM_DEV_PREVIEW = '1';
const { app, BrowserWindow, Menu, Tray, nativeImage, globalShortcut, ipcMain, protocol, net, shell, dialog, session, screen, Notification } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const workspaceCapabilities = Object.freeze(require('./workspace-contract.cjs').manifest(path.resolve(__dirname,'..')));
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { atomicWrite, setStorageDiagnostics } = require('./file-store.cjs');
const {LocalDiagnostics,diagnosticsDirectory,tagWindow,windowRole,attachDiagnostics}=require('./diagnostics.cjs');
const {RendererRecovery,installFatalExit}=require('./renderer-recovery.cjs');
const {GlobalShortcutRegistry}=require('./global-shortcuts.cjs');
const {fitWindowBounds,bindWindowWorkArea}=require('./window-geometry.cjs');
const {trustedWindowFrame,trustedWritingHost}=require('./ipc-boundary.cjs');
const {installEditContextMenu}=require('./edit-context-menu.cjs');
const { StorageLocation } = require('./storage-location.cjs');
const { developmentProfile, validateDevelopmentDirectory, allowMultipleInstances } = require('./development-profile.cjs');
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
let window, tray, store, location, noteWindows, agentFloat, changingLocation = false, allowClose = false, closeRequested = false;
let updates, updateTimer, updatePreparing = false, installApproved = false, updateRequestId='';
let explicitQuit = false,pendingAgentQuit=false;
let closeToTray=false, trayAction='compose', newNoteCloseAfterPublish=false, aiEntriesVisible=true, diagnosticsEnabled=true, preferencesFile='';
let diagnostics,mainRecovery;
let preferencesWrites=Promise.resolve();
let chatPreferences={sendKey:'enter',fontScale:100,autoFollow:true,defaultPermission:'confirm',customInstructions:''};
function normalizeChatPreferences(value){return {sendKey:value?.sendKey==='ctrl-enter'?'ctrl-enter':'enter',fontScale:[90,100,110,120].includes(value?.fontScale)?value.fontScale:100,autoFollow:value?.autoFollow!==false,defaultPermission:['readonly','direct'].includes(value?.defaultPermission)?value.defaultPermission:'confirm',customInstructions:typeof value?.customInstructions==='string'?value.customInstructions.slice(0,4000):''};}
let pendingNoteLink=findNoteLink(process.argv), noteLinkReady=false;
function updateClientPreferences(patch){
 const pending=preferencesWrites.then(async()=>{const next={closeToTray,trayAction,newNoteCloseAfterPublish,aiEntriesVisible,diagnosticsEnabled,chatPreferences,...patch};await atomicWrite(preferencesFile,JSON.stringify(next,null,2));closeToTray=next.closeToTray;trayAction=next.trayAction;newNoteCloseAfterPublish=next.newNoteCloseAfterPublish===true;aiEntriesVisible=next.aiEntriesVisible!==false;diagnosticsEnabled=next.diagnosticsEnabled!==false;chatPreferences=normalizeChatPreferences(next.chatPreferences);return next;});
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
  if (migration.error) {
    // A competing startup may still be publishing. Do not run a writable
    // legacy profile on failure and risk splitting the library across profiles.
    console.error('Fomo profile migration did not complete:', migration.error.code || 'migration-failed');
    dialog.showErrorBox('Fomo 数据迁移未完成','原有资料已保留，未启动空白或不完整的资料库。请关闭其他 Fomo 窗口后重试；如果仍无法启动，请保留原资料目录及目标目录并进行恢复。');
    app.exit(1);
    return;
  }

}
app.setPath('userData', userDirectory);
preferencesFile=path.join(userDirectory,'preferences.json');
const aiSettings=new AiSettings(path.join(userDirectory,'ai-settings.json'));
const semanticIndex=new (require('./ai-semantic.cjs').LocalSemanticIndex)();
// Isolated regression profiles must not contend with one another or with a
// developer's open Fomo window when release checks run back to back.
const locked = allowMultipleInstances(app.isPackaged) ? true : app.requestSingleInstanceLock();
if (!locked) app.quit();
else {
  // Read the opt-out before writing the first local diagnostic record.
  try{if(fsSync.statSync(preferencesFile).size>65536)diagnosticsEnabled=false;else diagnosticsEnabled=JSON.parse(fsSync.readFileSync(preferencesFile,'utf8')).diagnosticsEnabled!==false;}catch(error){if(error.code!=='ENOENT')diagnosticsEnabled=false;}
  diagnostics=new LocalDiagnostics({directory:diagnosticsDirectory({packaged:app.isPackaged,userDirectory}),version:app.getVersion(),enabled:()=>diagnosticsEnabled});
  const detachDiagnostics=attachDiagnostics(app,diagnostics);
  const detachFatal=installFatalExit(process,{notice:()=>dialog.showErrorBox('Fomo 遇到严重错误','为避免继续写入不稳定状态，Fomo 将停止运行。请重新打开后检查恢复草稿；最近未保存的输入可能无法恢复。'),exit:code=>app.exit(code),onRejection:error=>diagnostics.record('app.unhandled-rejection',{code:error?.code})});
  setStorageDiagnostics(error=>diagnostics.record('storage.write-failed',{code:error?.code}));
  diagnostics.record('app.start');
  app.once('will-quit',()=>{diagnostics.record('app.shutdown');detachDiagnostics();detachFatal();setStorageDiagnostics(null);});
  // Repair inherited credential encryption only after owning the profile lock.
  if (app.isPackaged) {
    const cryptMigration = adoptLegacyCryptKey({ appData: appDataDirectory, target: userDirectory, legacyNames: ['WriteBoom', 'Memo Flow'] });
    if (cryptMigration.error) console.error('Fomo API Key 加密配置迁移失败：' + cryptMigration.error.message);
  }
  app.setAppUserModelId('com.tanyaoo.fomo');
  app.on('second-instance', (_event, argv) => { const link=findNoteLink(argv); if(link.matched){pendingNoteLink=link;handleNoteLink(link);}else showMainWindow(); });
  app.on('open-url', (event,url) => { event.preventDefault(); const link=parseNoteLink(url); if(link.matched){pendingNoteLink=link;handleNoteLink(link);} });
  app.on('activate', () => showMainWindow());
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.whenReady().then(start).then(()=>diagnostics.record('app.ready')).catch(error => { diagnostics.record('app.start-failed',{code:error?.code}); dialog.showErrorBox('Fomo 启动失败', error.message); app.exit(1); });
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

function mainAvailable(){return !!window&&!window.isDestroyed()&&!mainRecovery?.unavailable&&!window.webContents.isCrashed();}
function focusEditor() {
  if (changingLocation) return;
  if(mainRecovery?.unavailable){void mainRecovery.request();return;}
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show(); window.focus();
  window.webContents.send('desktop:focus-editor');
}
function showMainWindow(){
  if(!window||window.isDestroyed())return false;
  if(window.isMinimized())window.restore();
  window.show();window.focus();
  if(mainRecovery?.unavailable){void mainRecovery.request();return false;}
  if(!mainAvailable())return false;
  window.webContents.send('desktop:show-main');
  return true;
}
function handleNoteLink(link){
  if(!link?.matched||!window||window.isDestroyed()||!noteLinkReady){pendingNoteLink=link;if(mainRecovery?.unavailable)void mainRecovery.request();return false;}
  pendingNoteLink=null;showMainWindow();
  if(link.id)window.webContents.send('desktop:open-memo',link.id);
  else window.webContents.send('desktop:open-note-link-error');
  return true;
}
const agentAllowedChannels=new Set(['memo:read','desktop:update-status','desktop:installation-origin','ai:get-settings','ai:memory-profile-read','ai:models','ai:complete','ai:context-expand','ai:workspace-topics','ai:workspace-action','ai:web-reading','ai:semantic-search','ai:semantic-clear','ai:semantic-cancel','ai:read-conversations','ai:save-conversations','ai:tasks-list','ai:tasks-save','ai:tasks-remove','ai:tasks-cancel','ai:tasks-read','desktop:open-note','desktop:new-document','desktop:expand-writing','ai:attach-materials','desktop:share-image','desktop:export']);
const mainSender=e=>trustedWindowFrame(e,window,HOME);
const agentSender=e=>agentFloat?.owns(e)===true;
function handle(channel, callback) {
  ipcMain.handle(channel, async (event, ...args) => {
    if(!mainSender(event)&&!(agentAllowedChannels.has(channel)&&agentSender(event)))throw Error('拒绝非应用窗口的请求');if(channel==='ai:save-conversations'&&agentFloat?.active&&!agentSender(event))throw Error('独立 Agent 正在管理会话；主窗口不可覆盖历史');
    return callback(...args);
  });
}
async function start() {
  const agentEditRequests=new Map();let shortcutRegistry=null;let updateShortcutTooltip=()=>{};
  if(app.isPackaged)for(const scheme of NOTE_SCHEMES){try{app.setAsDefaultProtocolClient(scheme);}catch(error){console.error('注册笔记链接失败：'+error.message);}}
  await fs.mkdir(userDirectory, { recursive: true });
  installOrigin=await installationOrigin({directory:userDirectory,executablePath:app.isPackaged?process.execPath:null});
  try{const p=JSON.parse(await fs.readFile(preferencesFile,'utf8'));closeToTray=p.closeToTray===true;if(['compose','main','none'].includes(p.trayAction))trayAction=p.trayAction;else if(p.trayAction==='agent')trayAction='main';newNoteCloseAfterPublish=p.newNoteCloseAfterPublish===true;aiEntriesVisible=p.aiEntriesVisible!==false;diagnosticsEnabled=p.diagnosticsEnabled!==false;chatPreferences=normalizeChatPreferences(p.chatPreferences);}catch{}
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
    if (url.host !== 'app' || !['index.html','core.js','workspace-contract.js','ai-context.js','ai-reasoning.js','ai-insights.js','ai-memory.js','store.js','tag-sidebar.js','notion-icons.js','emoji-list.js','export.js','app.js','style.css','classic.css','reference.css','fidelity.css','sidebar.css','numbers-font.css','ui-font.css','HarmonyOS_Sans_SC_Regular.ttf','HarmonyOS_Sans_SC_Light.ttf','HarmonyOS_Sans_SC_Bold.ttf','SourceHanSansCN-Regular.otf','signature-latin.ttf','signature-aa-preview.ttf','cards.css','share.css','image-lightbox.css','image-lightbox.js','accent-theme.css','tonal-surfaces.css','ai-chat-shell.css','ai-chat-shell.js','fomo-logo-dark.svg','ai-provider-logos/openai.svg','ai-provider-logos/claude-color.svg','ai-provider-logos/deepseek-color.svg','ai-provider-logos/qwen-color.svg','ai-provider-logos/siliconcloud-color.svg','ai-provider-logos/zhipu-color.svg','ai-provider-logos/kimi-color.svg','ai-provider-logos/kimi-dark.svg','ai-provider-logos/doubao-color.svg','ai-provider-logos/openrouter.svg','ai-provider-logos/gemini-color.svg','ai-provider-logos/ollama.svg','accent-theme.js','editor.js','editor-tags.js','icons.js','classic.js','markup.js','interactions.js','note.html','note.js','note-window.css','long-writing.css'].includes(file)) return new Response('Not found', { status: 404 });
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
  const initialGeometry=fitWindowBounds(savedWindow,screen,{width:1208,height:900,minWidth:400,minHeight:600});
  window = new BrowserWindow({ ...initialGeometry.bounds,
    minWidth: initialGeometry.minWidth, minHeight: initialGeometry.minHeight, title: 'Fomo', backgroundColor: '#fafafa', show: false,
    ...(process.platform === 'win32' ? {titleBarStyle:'hidden',titleBarOverlay:{color:'#fcfbf6',symbolColor:'#353535',height:32}} : {}),
    autoHideMenuBar: true, icon: path.join(__dirname, 'assets/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: !(!app.isPackaged && process.argv.includes('--self-test')) }
  });
  tagWindow(window,'main');
  bindWindowWorkArea(window,screen,{minWidth:400,minHeight:600});
  installEditContextMenu(window);
  const windowFile = path.join(userDirectory, 'window.json');
  let windowSaveTimer;
  const {dockGeometry,originalDockBounds}=require('./agent-dock-geometry.cjs');
  const currentWindowState=()=>window&&!window.isDestroyed()?{...originalDockBounds(window),maximized:window.isMaximized()}:null;
  handle('agent:dock-layout',(open,cssWidth)=>dockGeometry(window,screen,open,cssWidth));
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
  noteWindows=new NoteWindows({root:app.getAppPath(),getStore:()=>store,getComposeBounds:()=>composeWindow.defaultBounds(),onCompose:(bounds,initial)=>composeWindow.newWindow(bounds,initial),onOpenWritingDraft:(id,bounds)=>composeWindow.openWritingDraft(id,bounds),onSaved:id=>{if(window&&!window.isDestroyed())window.webContents.send('desktop:note-saved',id);if(agentFloat?.active)agentFloat.win.webContents.send('desktop:note-saved',id);},onEdit:id=>{if(window.isMinimized())window.restore();window.show();window.focus();window.webContents.send('desktop:open-memo',id);}});
  const composeWindow=new ComposeWindow({root:app.getAppPath(),getStore:()=>{if(changingLocation||closeRequested||updatePreparing||installApproved||allowClose)throw Error('请等待当前操作结束');return store;},canOpen:()=>!changingLocation&&!closeRequested&&!updatePreparing&&!installApproved&&!allowClose,boundsFile:path.join(userDirectory,'compose-window.json'),getNewNoteCloseAfterPublish:()=>newNoteCloseAfterPublish,onShowPublished:(id,bounds)=>noteWindows.open(id,false,bounds),onSaved:id=>{noteWindows.notify();if(window&&!window.isDestroyed())window.webContents.send('desktop:note-saved',id);if(agentFloat?.active)agentFloat.win.webContents.send('desktop:note-saved',id);}});
  // The independent writing profile is shared by trusted native writing hosts.
  const writingEntries=()=>[...composeWindow.sessions,...noteWindows.windows.values()];
  const writingHosts=()=>writingEntries().map(entry=>entry.window).filter(win=>win&&!win.isDestroyed());
  const writingDisplay=require('./writing-display.cjs').createWritingDisplay(path.join(userDirectory,'writing-display.json'),value=>{
    for(const host of writingHosts())host.webContents.send('writing:display-changed',value);
  });
  const authorizeWritingDisplay=event=>{
    const host=trustedWritingHost(event,writingEntries(),composeWindow.viewURL);
    if(!host)throw Error('拒绝非文稿窗口请求');return host;
  };
  ipcMain.handle('writing:agent-dock-layout',(event,open,extra)=>dockGeometry(authorizeWritingDisplay(event).window,screen,open,extra));
  const workspaceAnalysis=require('./workspace-analysis.cjs').createWorkspaceAnalysis(aiSettings,()=>accessStore(current=>current.readState()));
  const workspaceOwner=event=>{if(!mainSender(event)&&!agentSender(event))authorizeWritingDisplay(event);return event.sender.id;};
  const workspaceEdits=require('./workspace-edit.cjs'),workspaceEditJobs=new Map(),workspaceWriteChecks=new Map();
  ipcMain.on('agent:write-check-result',(event,requestId,allowed)=>{if(!mainSender(event))return;workspaceWriteChecks.get(requestId)?.(allowed===true);});
  async function checkMainWriteTarget(id){if(!window||window.isDestroyed())return;const requestId=require('node:crypto').randomUUID();const allowed=await new Promise(resolve=>{const end=value=>{clearTimeout(timer);workspaceWriteChecks.delete(requestId);resolve(value);};const timer=setTimeout(()=>end(false),1500);workspaceWriteChecks.set(requestId,end);window.webContents.send('agent:write-check',{requestId,id});});if(!allowed)throw Error('原笔记正在编辑或无法确认编辑状态，请保存草稿后重试');}
  async function guardAgentWrite(current,id){if(current!==store||changingLocation||closeRequested||updatePreparing)throw Error('资料库或窗口正在变化，请稍后重试');const draft=await current.readDraft();if(draft?.editing===id||draft?.inlineDrafts?.[id]||await current.readNoteDraft(id))throw Error('原文已有未保存的编辑草稿，请先保存或取消编辑');if([...noteWindows.windows.values()].some(e=>e.id===id&&(e.dirty||e.saving)))throw Error('原文正在其他窗口编辑，请先保存');await checkMainWriteTarget(id);}
  function notifyAgentWrite(id){if(window&&!window.isDestroyed())window.webContents.send('desktop:note-saved',id);if(agentFloat?.active)agentFloat.win.webContents.send('desktop:note-saved',id);noteWindows.notify(id);composeWindow.notifyPreferences();}
  ipcMain.handle('ai:workspace-edit-preview',async(event,id)=>{workspaceOwner(event);return workspaceEdits.info(workspaceEdits.target((await accessStore(s=>s.readState())).memos,id));});
  ipcMain.handle('ai:workspace-edit-generate',async(event,payload)=>{const owner=workspaceOwner(event),id=payload?.requestId;if(typeof id!=='string'||id.length>100||workspaceEditJobs.has(owner))throw Error('编辑请求无效或正在生成');const active=store;workspaceEditJobs.set(owner,id);const destroyed=()=>aiSettings.cancel(id);event.sender.once('destroyed',destroyed);try{return await workspaceEdits.generate({read:()=>{if(store!==active||changingLocation)throw Error('资料库已变化');return accessStore(s=>s.readState());},aiSettings,payload,requestId:id});}finally{event.sender.removeListener('destroyed',destroyed);workspaceEditJobs.delete(owner);}});
  ipcMain.handle('ai:workspace-edit-cancel',(event,id)=>{const owner=workspaceOwner(event);return workspaceEditJobs.get(owner)===id&&aiSettings.cancel(id);});
  ipcMain.handle('ai:workspace-edit-apply',async(event,payload)=>{workspaceOwner(event);const current=store;await guardAgentWrite(current,payload?.proposal?.id);const receipt=await workspaceEdits.applyEdit(current,payload.proposal,{mode:payload.mode,authorized:payload.authorized===true,assertCurrent:()=>{if(current!==store||changingLocation||closeRequested||updatePreparing)throw Error('资料库已变化');}});if(receipt.id)notifyAgentWrite(receipt.id);return receipt;});
  ipcMain.handle('ai:workspace-edit-undo',async(event,receipt)=>{workspaceOwner(event);const current=store;await guardAgentWrite(current,receipt?.id);const undone=await workspaceEdits.undoEdit(current,receipt,{assertCurrent:()=>{if(current!==store||changingLocation||closeRequested||updatePreparing)throw Error('资料库已变化');}});notifyAgentWrite(undone.id);return undone;});
  ipcMain.handle('ai:workspace-capabilities',event=>{workspaceOwner(event);return workspaceCapabilities;});
  ipcMain.handle('ai:workspace-full-preview',async(event,call)=>{workspaceOwner(event);return workspaceAnalysis.preview(call);});
  ipcMain.handle('ai:workspace-full-run',async(event,payload)=>{const owner=workspaceOwner(event),sender=event.sender,id=payload?.requestId;const cancel=()=>workspaceAnalysis.cancel(owner,id);sender.once('destroyed',cancel);try{return await workspaceAnalysis.run(owner,payload,(done,total,label)=>{if(!sender.isDestroyed())sender.send('ai:workspace-full-progress',{requestId:id,done,total,label});});}finally{sender.removeListener('destroyed',cancel);}});
  ipcMain.handle('ai:workspace-full-cancel',(event,id)=>{const owner=workspaceOwner(event);return workspaceAnalysis.cancel(owner,id);});
  ipcMain.handle('desktop:ai-entries-get',event=>{if(!mainSender(event)&&!agentSender(event))authorizeWritingDisplay(event);return aiEntriesVisible;});
  ipcMain.handle('desktop:chat-preferences-get',event=>{if(!mainSender(event)&&!agentSender(event))authorizeWritingDisplay(event);return {...chatPreferences};});
  const chatProfiles=require('./chat-profiles.cjs').createChatProfiles(path.join(userDirectory,'chat-profiles.json'),aiSettings);
  ipcMain.handle('ai:chat-profiles-list',event=>{if(!mainSender(event)&&!agentSender(event))authorizeWritingDisplay(event);return chatProfiles.list();});
  handle('ai:chat-profiles-save',value=>chatProfiles.save(value));handle('ai:chat-profiles-remove',id=>chatProfiles.remove(id));
  handle('desktop:chat-preferences-set',async value=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['sendKey','fontScale','autoFollow','defaultPermission','customInstructions'].includes(k))||('sendKey'in value&&!['enter','ctrl-enter'].includes(value.sendKey))||('fontScale'in value&&![90,100,110,120].includes(value.fontScale))||('autoFollow'in value&&typeof value.autoFollow!=='boolean')||('defaultPermission'in value&&!['confirm','readonly','direct'].includes(value.defaultPermission))||('customInstructions'in value&&(typeof value.customInstructions!=='string'||value.customInstructions.length>4000)))throw Error('无效的对话设置');const next=await updateClientPreferences({chatPreferences:normalizeChatPreferences({...chatPreferences,...value})});for(const host of [window,...writingHosts(),...(agentFloat?.active?[agentFloat.win]:[])])if(host&&!host.isDestroyed())host.webContents.send('desktop:chat-preferences-changed',next.chatPreferences);return next.chatPreferences;});
  handle('desktop:ai-entries-set',async value=>{if(typeof value!=='boolean')throw Error('AI 入口显示状态无效');const next=await updateClientPreferences({aiEntriesVisible:value});for(const host of [window,...writingHosts(),...(agentFloat?.active?[agentFloat.win]:[])])if(host&&!host.isDestroyed())host.webContents.send('desktop:ai-entries-changed',next.aiEntriesVisible);return next.aiEntriesVisible;});
  ipcMain.handle('writing:clipboard-image',(event,url)=>{if(!mainSender(event))authorizeWritingDisplay(event);return require('./clipboard-image.cjs').download(url);});
  const writingAI=require('./writing-ai.cjs').createWritingAI(path.join(userDirectory,'writing-ai-skills.json'),aiSettings,{validateBackground:async request=>{const data=memoryProfile.chatBackground(await accessStore(current=>memoryProfile.read(current)));if(data.fingerprint!==request.fingerprint)throw Error('记忆或个人背景已变化，请重新核对后发送');if(request.memory&&!data.memory||request.about&&!data.about)throw Error('已选个人背景不可用，请重新核对');return {memory:request.memory?data.memory:'',about:request.about?data.about:''};},validateSources:async sources=>{const state=await accessStore(current=>current.readState());require('../dist/ai-context.js').validate(state.memos,sources);if(sources.some(s=>!state.memos.some(m=>m.id===s.id&&!m.deleted&&(MemoCore.isDocument(m)?'document':'note')===s.kind)))throw Error('参考资料类型已变化或不可用，请重新选择');return require('./writing-source-snapshot.cjs').cleanWritingSources(sources.map(s=>{const m=state.memos.find(m=>m.id===s.id);return {id:m.id,updated:m.updated,created:m.created,kind:MemoCore.isDocument(m)?'document':'note',text:s.text,truncated:m.content.length>s.text.length,title:String(MemoCore.documentTitle(m)||'笔记').slice(0,160)};}));}});
  const authorizeMainAI=event=>{if(!mainSender(event)&&!agentSender(event))throw Error('forbidden');};
  ipcMain.handle('ai:writing-skills',event=>{authorizeMainAI(event);return writingAI.info().then(x=>x.skills);});
  ipcMain.handle('ai:save-writing-skill',(event,payload)=>{authorizeMainAI(event);return writingAI.saveSkill(payload);});
  ipcMain.handle('ai:remove-writing-skill',(event,id)=>{authorizeMainAI(event);return writingAI.removeSkill(id);});
  const verifyWritingChatKey=async(event,key)=>{const host=authorizeWritingDisplay(event);const actual=host.viewURL?(await host.getStore().readComposeDraft())?.submissionId:host.id;if(typeof key!=='string'||actual!==key||!/^\d{14}-[a-f0-9]{16}$/.test(key))throw Error('当前文稿已变化，历史对话仍保留');return key;};
  ipcMain.handle('writing:agent-background-read',async event=>{authorizeWritingDisplay(event);return memoryProfile.chatBackground(await accessStore(current=>memoryProfile.read(current)));});
  const writingContextRequests=new Map();
  ipcMain.handle('writing:context-expand',async(event,payload)=>{authorizeWritingDisplay(event);const id=payload?.requestId;if(typeof id!=='string'||writingContextRequests.has(id))throw Error('本机检索请求无效');writingContextRequests.set(id,event.sender.id);try{return await require('./ai-context-expansion.cjs').expandQuestion(aiSettings,payload);}finally{writingContextRequests.delete(id);}});
  ipcMain.handle('writing:context-expand-cancel',(event,requestId)=>{authorizeWritingDisplay(event);if(writingContextRequests.get(requestId)!==event.sender.id)return false;return aiSettings.cancel(requestId);});
  ipcMain.handle('writing:ai-chat-read',async(event,key)=>{await verifyWritingChatKey(event,key);return accessStore(current=>current.readWritingChat(key));});
  ipcMain.handle('writing:ai-chat-save',async(event,key,revision,snapshot)=>{await verifyWritingChatKey(event,key);return accessStore(current=>current.saveWritingChat(key,revision,snapshot));});
  ipcMain.handle('writing:ai-info',event=>{authorizeWritingDisplay(event);return writingAI.info();});
  ipcMain.handle('writing:ai-models',(event,payload)=>{authorizeWritingDisplay(event);return writingAI.models(payload);});
  ipcMain.handle('writing:ai-save-skill',(event,payload)=>{authorizeWritingDisplay(event);return writingAI.saveSkill(payload);});
  ipcMain.handle('writing:ai-remove-skill',(event,id)=>{authorizeWritingDisplay(event);return writingAI.removeSkill(id);});
  async function writingPreview(event,payload,stream=false){
    authorizeWritingDisplay(event);const sender=event.sender,owner=sender.id,requestId=payload?.requestId;
    if(stream&&(payload?.chat!==true||typeof requestId!=='string'||!/^writing-ui-[a-z0-9-]{8,80}$/.test(requestId)))throw Error('文稿流式请求无效');
    const cancel=()=>writingAI.cancel(owner);sender.once('destroyed',cancel);sender.once('render-process-gone',cancel);
    const emit=stream?delta=>{if(!sender.isDestroyed())sender.send('writing:ai-chunk',{requestId,delta});}:null;
    try{return await writingAI.preview(owner,payload,emit);}finally{sender.removeListener('destroyed',cancel);sender.removeListener('render-process-gone',cancel);}
  }
  ipcMain.handle('writing:ai-preview',(event,payload)=>writingPreview(event,payload));
  ipcMain.handle('writing:ai-stream',(event,payload)=>writingPreview(event,payload,true));
  ipcMain.handle('writing:ai-cancel',event=>{authorizeWritingDisplay(event);return writingAI.cancel(event.sender.id);});
  ipcMain.handle('writing:display-get',(event,legacy)=>{authorizeWritingDisplay(event);return writingDisplay.get(legacy);});
  ipcMain.handle('writing:display-update',(event,patch)=>{authorizeWritingDisplay(event);return writingDisplay.update(patch);});
  const local=require('./local-window.cjs').createLocalWorkspace({
    profile:userDirectory,dataDir:()=>store.directory,hosts:writingEntries,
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
  const recoveryMessages={compose:'新建窗口发生异常，已保存草稿可从文稿库继续编辑。',note:'笔记窗口发生异常，请重新打开原笔记恢复已保存草稿。',agent:'Agent 窗口发生异常，请重新打开恢复已保存会话。',float:'浮窗发生异常，下次打开将重新加载。'};
  app.on('render-process-gone',(_event,contents,details)=>{
    const role=windowRole(contents),message=recoveryMessages[role];if(!message||details?.reason==='clean-exit'||allowClose||installApproved)return;
    try{if(mainAvailable()&&window.isVisible())window.webContents.send('desktop:window-recovery',role);else if(app.isPackaged&&Notification.isSupported()){const notice=new Notification({title:'Fomo',body:message,silent:true});notice.on('click',()=>showMainWindow());notice.show();}}catch{}
  });
  mainRecovery=new RendererRecovery({
    isClosing:()=>allowClose||installApproved||window.isDestroyed(),
    onFailed:()=>{
      closeRequested=false;explicitQuit=false;pendingAgentQuit=false;noteLinkReady=false;
      for(const request of agentEditRequests.values()){clearTimeout(request.timer);request.resolve(false);}agentEditRequests.clear();
      if(updatePreparing&&!installApproved){updatePreparing=false;updateRequestId='';clearTimeout(updateTimer);updateTimer=null;updates?.cancelPrepare();}
    },
    prompt:async()=>{
      if(window.isDestroyed())return false;
      const result=await dialog.showMessageBox(window,{type:'warning',title:'Fomo 界面暂时不可用',message:'主界面发生异常，需要重新加载。',detail:'已保存的笔记和恢复草稿仍保留。最近尚未保存的输入可能无法恢复，其他编辑窗口不会被关闭。',buttons:['重新加载','稍后处理'],defaultId:0,cancelId:1,noLink:true});return result.response===0;
    },
    reload:async()=>{
      const generation=mainRecovery.generation;
      for(let i=0;changingLocation&&i<300;i++)await new Promise(resolve=>setTimeout(resolve,100));
      if(changingLocation||mainRecovery.generation!==generation||allowClose||installApproved)throw Error('Recovery deferred');
      await store.tail;
      if(changingLocation||mainRecovery.generation!==generation||allowClose||installApproved)throw Error('Recovery deferred');
      await window.loadURL(HOME);
    },
    onRecovered:()=>{
      noteLinkReady=true;diagnostics.record('renderer.recover',{role:'main'});window.show();window.focus();window.webContents.send('desktop:show-main');if(agentFloat?.active)window.webContents.send('agent:detached-state',{active:true});
      if(pendingNoteLink?.matched){const link=pendingNoteLink;pendingNoteLink=null;handleNoteLink(link);}
    },
    onDeferred:()=>{if(!window.isDestroyed())window.hide();},
    onError:()=>{if(!window.isDestroyed())void dialog.showMessageBox(window,{type:'warning',message:'暂时无法恢复主界面。请完成其他窗口的编辑，再从托盘打开 Fomo 重试。'}).catch(()=>{});}
  });
  window.webContents.on('render-process-gone',(_event,details)=>mainRecovery.gone(details));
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
    if(mainRecovery?.unavailable&&!allowClose){event.preventDefault();if(closeToTray&&!explicitQuit){window.hide();return;}void mainRecovery.request();return;}
    if (closeToTray && !explicitQuit && !allowClose && !changingLocation) { event.preventDefault(); window.hide(); return; }
    if (updatePreparing) { event.preventDefault(); return; }
    if(agentFloat?.active&&!allowClose){event.preventDefault();pendingAgentQuit=true;agentFloat.focus();agentFloat.requestClose();return;}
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
  updates = new Updates({ updater, directory: userDirectory, version: app.getVersion(), onFailure:(stage,code)=>diagnostics.record('updater.'+stage+'-failed',{code}), enabled: (app.isPackaged && process.platform === 'win32') || testUpdates, notify: value => {
    if (mainAvailable()) window.webContents.send('desktop:update-state', value);
    if (value.phase === 'error' && installApproved) { installApproved = false; allowClose = false; if(mainAvailable())window.webContents.send('desktop:update-aborted'); }
  } });
  await updates.init();
  if (testUpdates) await require('../scripts/update-fixture.cjs')({updater,userDirectory});
  handle('desktop:update-status', () => updates.status());
  handle('desktop:update-check', () => updates.check());
  handle('desktop:update-download', () => updates.download());
  handle('desktop:update-preference', auto => updates.preference(auto));
  const prepareUpdate = () => {
    if(agentFloat?.active)throw Error('请先关闭独立 Agent 窗口，保存会话后再安装更新');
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
    const generation=mainRecovery.generation;
    updateRequestId='';
    clearTimeout(updateTimer);
    if (ok !== true) { updatePreparing = false; updates.cancelPrepare(); window.webContents.send('desktop:update-aborted'); return false; }
    try {
      await store.tail;
      if(!mainRecovery.current(generation)||!updatePreparing)return false;
      if (noteWindows.hasPendingEdits()) throw Error('独立笔记窗口仍有未保存的修改');
      if (local.isOpen()) throw Error('请先关闭正在编辑的本地文件');
      if ((composeWindow.hasOpenWindows())) throw Error('新建笔记窗口仍在打开');
      clearTimeout(windowSaveTimer); windowSaveTimer = null;
      await writeWindowState();
      if(!mainRecovery.current(generation)||!updatePreparing)return false;
      if (local.isOpen()) throw Error('请先关闭正在编辑的本地文件');
      if ((composeWindow.hasOpenWindows())) throw Error('新建笔记窗口仍在打开');
      updatePreparing = false; installApproved = true; allowClose = true;
      updates.install();
      if (updates.status().phase === 'error') { installApproved = false; allowClose = false; window.webContents.send('desktop:update-aborted'); }
      return true;
    } catch {
      if(!mainRecovery.current(generation))return false;
      updatePreparing = false; installApproved = false; allowClose = false; updates.cancelPrepare(); if(mainAvailable())window.webContents.send('desktop:update-aborted'); return false;
    }
  });
  handle('desktop:finish-close', async ok => {
    const generation=mainRecovery.generation;
    if(!mainRecovery.current(generation))return false;
    closeRequested = false;
    if (ok!==true) { explicitQuit=false; await dialog.showMessageBox(window, { type: 'warning', title: '内容尚未安全保存', message: '请先保存笔记或 AI 对话、处理未发送的附件，再关闭应用。' }); return; }
    if (noteWindows.hasPendingEdits()) { explicitQuit=false; await dialog.showMessageBox(window, { type: 'warning', title: '独立笔记尚未保存', message: '请先保存或取消独立笔记窗口中的修改，再退出应用。' });noteWindows.focusPending();return false; }
    if ((composeWindow.hasOpenWindows())) { explicitQuit=false; await dialog.showMessageBox(window, { type: 'warning', title: '新建笔记窗口仍在打开', message: '请先保存并关闭新建笔记窗口，再退出应用。' });composeWindow.focusOpenWindow();return false; }
    clearTimeout(windowSaveTimer); windowSaveTimer = null;
    await store.tail;
    if(!mainRecovery.current(generation))return false;
    await writeWindowState();
    if(!mainRecovery.current(generation))return false;
    if ((composeWindow.hasOpenWindows())) { explicitQuit=false; await dialog.showMessageBox(window, { type: 'warning', title: '新建笔记窗口仍在打开', message: '请先保存并关闭新建笔记窗口，再退出应用。' }); composeWindow.focusOpenWindow(); return false; }
    allowClose = true; window.close();
  });
  const accessStore = callback => { if (changingLocation) throw Error('正在迁移数据，请稍候'); if(installApproved)throw Error('正在安装更新，请稍候'); return callback(store); };
  handle('desktop:installation-origin',()=>installOrigin);
  handle('memo:init', () => accessStore(current => current.init({migrateMemoIds:!(!app.isPackaged&&process.env.MEMOFLOW_SKIP_ID_MIGRATION==='1')})));
  handle('memo:save', async (base, desired) => {const saved=await accessStore(current => current.save(base, desired));if(agentFloat?.active)agentFloat.win.webContents.send('desktop:note-saved','');noteWindows.notify();composeWindow.notifyPreferences();return saved;});
  handle('memo:theme', async theme=>{const saved=await accessStore(current=>current.setTheme(theme));noteWindows.notify();composeWindow.notifyPreferences();return saved;});
  handle('memo:accent-theme', async theme=>{const saved=await accessStore(current=>current.setAccentTheme(theme));noteWindows.notify();composeWindow.notifyPreferences();return saved;});
  handle('desktop:new-document',payload=>composeWindow.newWindow(null,payload||{}));
  handle('desktop:expand-writing',(id,draft)=>noteWindows.open(id,false,null,null,{draft}));
  handle('ai:attach-materials',async(payload)=>{if(changingLocation||closeRequested||updatePreparing||installApproved)throw Error('请等待当前操作结束');const id=payload?.documentId,sources=payload?.sources;if(typeof id!=='string'||!Array.isArray(sources)||!sources.length||sources.length>10)throw Error('请选择文稿和来源');const state=await accessStore(current=>current.readState()),doc=state.memos.find(m=>m.id===id&&!m.deleted&&MemoCore.isDocument(m));if(!doc)throw Error('目标文稿已不存在');const notes=sources.map(source=>state.memos.find(m=>m.id===source?.id&&!m.deleted&&!MemoCore.isDocument(m)&&m.updated===source.updated));if(notes.some(m=>!m))throw Error('来源已变化或不可用，请重新确认');const materialIds=MemoCore.materialIds([...(doc.materialIds||[]),...notes.map(m=>m.id)],doc.id);if(JSON.stringify(materialIds)===JSON.stringify(doc.materialIds||[])){await noteWindows.open(id,false);return {added:0};}if([...noteWindows.windows.values()].some(e=>e.id===id&&!e.window.isDestroyed()))throw Error('目标文稿正在打开；请保存并关闭后再加入素材，现有草稿未修改');await noteWindows.open(id,false,null,null,{draft:{base:doc,content:doc.content,html:doc.html||'',images:doc.images||[],references:doc.references||[],materialIds,selection:{anchor:1,head:1}}});return {added:materialIds.length-(doc.materialIds||[]).length};});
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
  handle('desktop:set-diagnostics',async value=>{if(typeof value!=='boolean')throw Error('诊断设置无效');return (await updateClientPreferences({diagnosticsEnabled:value})).diagnosticsEnabled;});
  handle('desktop:export-diagnostics',async()=>{const selected=await dialog.showSaveDialog(window,{title:'导出本地诊断日志',defaultPath:path.join(app.getPath('documents'),'Fomo-diagnostics-'+new Date().toISOString().slice(0,10)+'.json'),filters:[{name:'JSON',extensions:['json']}]});if(selected.canceled||!selected.filePath)return false;const report=await diagnostics.snapshot();let fd;try{fd=await fs.open(selected.filePath,'wx');await fd.writeFile(JSON.stringify(report,null,2));await fd.sync();await fd.close();fd=null;return true;}catch(error){if(fd){await fd.close().catch(()=>{});await fs.unlink(selected.filePath).catch(()=>{});}throw Error(error.code==='EEXIST'?'请选择新的文件名，已有文件未被覆盖':'无法导出诊断日志，请选择可写目录');}});
  handle('desktop:set-close-to-tray',async value=>{return (await updateClientPreferences({closeToTray:value===true})).closeToTray;});
  handle('desktop:set-tray-action',async value=>{if(!['compose','main','none'].includes(value))throw Error('托盘操作无效');return (await updateClientPreferences({trayAction:value})).trayAction;});
  handle('desktop:set-new-note-close-after-publish',async value=>{if(typeof value!=='boolean')throw Error('新建笔记窗口行为无效');return (await updateClientPreferences({newNoteCloseAfterPublish:value})).newNoteCloseAfterPublish;});
  handle('desktop:set-auto-launch',enabled=>{if(!app.isPackaged||process.platform!=='win32')throw Error('开机自启仅安装版 Windows 应用可设置');if(typeof enabled!=='boolean')throw Error('开机自启参数无效');app.setLoginItemSettings({openAtLogin:enabled,path:process.execPath});const actual=app.getLoginItemSettings({path:process.execPath}).openAtLogin;if(actual!==enabled)throw Error('系统未接受开机自启设置');return actual;});
  const taskEngines=new WeakMap();
  const notifyTaskChange=()=>{if(!window.isDestroyed())window.webContents.send('ai:tasks-changed');if(agentFloat?.active&&!agentFloat.win.isDestroyed())agentFloat.win.webContents.send('ai:tasks-changed');};
  const tasksFor=current=>{let engine=taskEngines.get(current);if(!engine){engine=new (require('./ai-tasks.cjs').AgentTasks)(current.directory,aiSettings,async()=>(await current.readState()).memos,()=>store===current&&!changingLocation&&!closeRequested&&!installApproved&&!updatePreparing,()=>{if(store===current)notifyTaskChange();});taskEngines.set(current,engine);}return engine;};
  handle('ai:tasks-list',()=>accessStore(current=>tasksFor(current).list()));
  handle('ai:tasks-save',value=>accessStore(current=>tasksFor(current).save(value)));
  handle('ai:tasks-remove',id=>accessStore(current=>tasksFor(current).remove(id)));
  handle('ai:tasks-cancel',id=>accessStore(current=>tasksFor(current).cancel(id)));
  handle('ai:tasks-read',id=>accessStore(current=>tasksFor(current).markRead(id)));
  const taskTimer=setInterval(()=>{try{accessStore(current=>tasksFor(current).tick()).catch(()=>{});}catch{}},15000);
  taskTimer.unref();
  window.once('closed',()=>{clearInterval(taskTimer);const engine=taskEngines.get(store);if(engine?.running)engine.cancel(engine.running.requestId);});
  agentFloat=new (require('./agent-window.cjs').AgentWindow)(HOME,result=>{if(mainAvailable())window.webContents.send('agent:detached-state',{active:false,...result});if(pendingAgentQuit){pendingAgentQuit=false;if(result.crashed){explicitQuit=false;return;}setTimeout(()=>{if(mainAvailable())window.close();},60);}});
  handle('agent:detach',async (id,fresh=false)=>{if(changingLocation||closeRequested||updatePreparing||installApproved)return false;const ok=await agentFloat.open(id,fresh===true);if(ok&&agentFloat.active&&!window.isDestroyed()){window.webContents.send('agent:detached-state',{active:true});return true;}return false;});
  handle('agent:focus',action=>{if(action&&(!['ask','insight','anchor','selection'].includes(action.type)||action.id&&typeof action.id!=='string'||action.ids&&(!Array.isArray(action.ids)||action.ids.length>200||action.ids.some(id=>typeof id!=='string'))))throw Error('无效 Agent 打开请求');return agentFloat.focus(action);});
  ipcMain.handle('agent:ready',event=>{if(!agentSender(event))throw Error('forbidden');return agentFloat.readySession();});
  ipcMain.handle('agent:close', (event,allow,id,dock)=>{if(!agentSender(event))throw Error('forbidden');if(allow!==true){pendingAgentQuit=false;explicitQuit=false;}return agentFloat.finish(allow===true,id,dock===true);});
  ipcMain.handle('agent:settings',event=>{if(!agentSender(event))throw Error('forbidden');if(!showMainWindow())return false;window.webContents.send('agent:show-settings');return true;});
  const agentSearchRequests=new Map();
  ipcMain.handle('agent:search-result',(event,id,ok)=>{if(!agentSender(event))throw Error('forbidden');const job=agentSearchRequests.get(id);if(!job)return false;clearTimeout(job.timer);agentSearchRequests.delete(id);job.resolve(ok===true);return true;});
  handle('agent:search-transfer',(question,ids,preserveDraft=false)=>{if(!agentFloat?.active||agentSearchRequests.size||typeof question!=='string'||question.length>500||!question.trim()||!Array.isArray(ids)||ids.length>10||ids.some(id=>typeof id!=='string'||id.length>200))throw Error('独立 Agent 暂不可用，或选择范围无效');const requestId=require('node:crypto').randomUUID();return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{agentSearchRequests.delete(requestId);reject(Error('独立 Agent 没有及时接收资料'));},8000);agentSearchRequests.set(requestId,{timer,resolve});if(!agentFloat.focus({type:'search',requestId,question,ids,preserveDraft:preserveDraft===true})){clearTimeout(timer);agentSearchRequests.delete(requestId);reject(Error('独立 Agent 不可用'));}});});
  ipcMain.handle('agent:edit-result',(event,id,ok)=>{if(!mainSender(event))throw Error('forbidden');const pending=agentEditRequests.get(id);if(!pending)return false;clearTimeout(pending.timer);agentEditRequests.delete(id);pending.resolve(ok===true);return true;});
  ipcMain.handle('agent:prepare-edit',async(event,payload)=>{if(!agentSender(event))throw Error('forbidden');if(!mainAvailable()||changingLocation||closeRequested||updatePreparing||agentEditRequests.size)throw Error('主窗口暂不可用或正在处理其他操作');const {id,original,proposed}=payload||{};if(typeof id!=='string'||id.length>200||!original||typeof original.content!=='string'||original.content.length>60000||typeof original.updated!=='string'||typeof proposed!=='string'||!proposed.trim()||proposed.length>60000||String(original.html||'').length>500000)throw Error('修改建议或原笔记快照无效');
    const active=store,m=(await accessStore(s=>s.readState())).memos.find(n=>n.id===id&&!n.deleted);if(!m||MemoCore.isDocument(m)||m.content!==original.content||m.updated!==original.updated||String(m.html||'')!==String(original.html||'')||active!==store)throw Error('原笔记已变化，请重新核对建议');
    const requestId=require('node:crypto').randomUUID();if(!showMainWindow())return false;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{agentEditRequests.delete(requestId);reject(Error('主窗口没有及时接收建议'));},8000);agentEditRequests.set(requestId,{timer,resolve});if(!window||window.isDestroyed()){clearTimeout(timer);agentEditRequests.delete(requestId);reject(Error('主窗口不可用'));return;}window.webContents.send('agent:load-edit',{requestId,id,original:{content:m.content,updated:m.updated,html:m.html},proposed});});
  });
  handle('desktop:mcp-config',(includeDocuments,allowCapture=false)=>{if(typeof includeDocuments!=='boolean'||typeof allowCapture!=='boolean')throw Error('连接范围无效');const args=[path.join(app.getAppPath(),'desktop','mcp-stdio.cjs'),'--data-dir',store.directory,...(includeDocuments?['--include-documents']:[]),...(allowCapture?['--allow-capture']:[])];return {command:process.execPath,args,env:{ELECTRON_RUN_AS_NODE:'1'},scope:includeDocuments?'short-notes-and-documents':'short-notes-only',allowCapture};});
  const mcpInbox=require('./mcp-inbox.cjs'),captureTransfers=new Set();
  handle('desktop:mcp-inbox-list',()=>accessStore(current=>mcpInbox.listStatus(current.directory)));
  handle('desktop:mcp-inbox-discard',(id,checksum)=>{if(captureTransfers.has(id))throw Error('当前记录正在移入草稿');return accessStore(current=>mcpInbox.remove(current.directory,id,checksum));});
  handle('desktop:mcp-inbox-open',async(id,checksum)=>{if(captureTransfers.has(id)||changingLocation||closeRequested||updatePreparing)throw Error('资料库正在处理其他操作');captureTransfers.add(id);const current=store;try{const record=await accessStore(s=>mcpInbox.read(s.directory,id));if(record.checksum!==checksum||current!==store)throw Error('待收录记录已变化，请重新核对');if(!await composeWindow.newWindow(null,{content:record.content,html:'',images:[],startLong:false}))throw Error('暂时无法打开编辑草稿');let removed=false;try{if(current===store){await accessStore(s=>mcpInbox.remove(s.directory,id,checksum));removed=true;}}catch{}return {opened:true,removed};}finally{captureTransfers.delete(id);}});

  function notifyAIConnection(status){const fields=['provider','id','name','providerName','baseUrl','model','accountId','reasoningEffort','reasoningLevels','ready','configured','enabled'];const pick=row=>Object.fromEntries(fields.filter(key=>row?.[key]!==undefined).map(key=>[key,row[key]]));const sanitized={...pick(status),profiles:(status.profiles||[]).map(pick)};for(const host of [window,...writingHosts(),...(agentFloat?.active?[agentFloat.win]:[])])if(host&&!host.isDestroyed())host.webContents.send('ai:connection-changed',sanitized);return status;}
  handle('ai:get-settings',()=>aiSettings.publicSettings());
  handle('ai:save-settings',async payload=>notifyAIConnection(await aiSettings.save(payload)));
  handle('ai:test',payload=>aiSettings.test(payload));
  handle('ai:models',payload=>aiSettings.models(payload));
  handle('ai:clear-provider-key',async provider=>notifyAIConnection(await aiSettings.clearProviderKey(provider)));
  handle('ai:chatgpt-sign-in',async id=>{const result=await aiSettings.signInChatGPT(typeof id==='string'?id:'');notifyAIConnection(result.settings);return result;});
  handle('ai:chatgpt-sign-out',async id=>{const result=await aiSettings.signOutChatGPT(id);notifyAIConnection(result.settings);return result;});
  handle('ai:chatgpt-cancel',()=>aiSettings.chatgpt.cancel());
  window.webContents.once('destroyed',()=>aiSettings.chatgpt.cancel());
  handle('memo:import-backup',options=>importBackup(window,options));
  handle('ai:context-expand',payload=>require('./ai-context-expansion.cjs').expandQuestion(aiSettings,payload));
  handle('ai:workspace-action',async (call,anchors=[])=>{const current=store,state=await accessStore(s=>s.readState()),result=await require('./workspace-agent.cjs').runWorkspaceCall(state.memos,call,{anchors:Array.isArray(anchors)?anchors:[]});if(current!==store||changingLocation)throw Error('资料库已变化，请重新查找');return result;});
  handle('ai:workspace-topics',async question=>{if(typeof question!=='string'||!question.trim()||question.length>2000)throw Error('工作区问题无效');const context=require('../dist/ai-context.js'),route=context.routeQuestion(question);if(route.kind!=='topics')throw Error('无效主题查询');const current=store,state=await accessStore(s=>s.readState()),result=await require('./workspace-query.cjs').executeWorkspaceQuery(state.memos,route);if(current!==store||changingLocation)throw Error('资料库已变化，请重新查找');return result;});
  handle('ai:complete',payload=>aiSettings.complete(payload,payload?.sourceSnapshot!==undefined?async()=>{const state=await accessStore(current=>current.readState());require('../dist/ai-context.js').validateWire(state.memos,payload.sourceSnapshot,payload.messages);}:null,payload?.chatRequest===true&&Array.isArray(payload.sourceSnapshot)&&!payload.insight));
  handle('ai:web-reading',payload=>aiSettings.webReading(payload));
  const memoryProfile=require('./ai-memory-profile.cjs');
  handle('ai:memory-profile-read',()=>accessStore(current=>memoryProfile.read(current)));
  handle('ai:memory-profile-save',request=>accessStore(current=>memoryProfile.save(current,request)));
  handle('ai:memory-profile-migrate',async request=>{const current=store,profile=await accessStore(s=>memoryProfile.read(s));if(profile.profile)return profile;const state=await accessStore(s=>s.readState());if(current!==store||request?.scope!==profile.scope||!memoryProfile.canMigrate(request,state.memos))return {...profile,needsReview:true};return memoryProfile.save(current,{scope:profile.scope,fingerprint:profile.fingerprint,memory:{...request.memory,connected:false},about:request.about||''});});
  const memoryJobs=new Map(),insightJobs=new Map();
  handle('ai:memory-generate',async spec=>{const M=require('../dist/ai-memory.js'),current=store,id=spec?.requestId;if(typeof id!=='string'||id.length>100||memoryJobs.has(id)||memoryJobs.size)throw Error('已有记忆生成请求或参数无效');const job={cancelled:false};memoryJobs.set(id,job);
    const verify=async()=>{if(job.cancelled)throw Error('记忆生成已取消');if(store!==current||changingLocation)throw Error('数据位置已变化');return M.verify((await accessStore(s=>s.readState())).memos,spec);};
    const progress=(done,total,label)=>{if(window&&!window.isDestroyed())window.webContents.send('ai:memory-progress',{requestId:id,done,total,label});};
    const send=async(system,user,maxTokens)=>{await verify();const result=await aiSettings.stream({requestId:id,expectedProvider:spec.expectedProvider,expectedBaseUrl:spec.expectedBaseUrl,expectedModel:spec.expectedModel,expectedAccountId:spec.expectedAccountId,strictCompletion:true,maxTokens,temperature:.3,messages:[{role:'system',content:system},{role:'user',content:user}]},()=>{},verify);await verify();return result.content;};
    try{const plan=await verify();if(plan.requests<=1){progress(0,1,'提取有依据的记忆碎片');return M.parse(await send(M.prompt,M.requestText(plan),4000),plan);}
      const batches=M.batches(plan),evidence=[];for(const [i,b] of batches.entries()){progress(i,plan.requests,'正在分析第 '+(i+1)+' / '+batches.length+' 批（'+b.sources.length+' 条）');const result=await send(M.batchPrompt,M.requestText(b),2500);evidence.push(...M.parseBatch(result,b));}
      progress(batches.length,plan.requests,'正在整合已核验的证据');const allowed=new Set(evidence.flatMap(e=>e.noteIndexes));const result=await send(M.synthesisPrompt,M.synthesisText(plan,evidence),4000);const parsed=M.parse(result,plan,allowed);parsed.coverage.extracted=evidence.length;progress(plan.requests,plan.requests,'全部批次校验完成');return parsed;
    }finally{memoryJobs.delete(id);}
  });
  const discoveryAI=require('./discovery-ai.cjs').createDiscoveryAI(aiSettings,()=>accessStore(current=>current.readState()));
  handle('ai:discovery-preview',payload=>discoveryAI.preview(payload));
  handle('ai:discovery-cancel',requestId=>discoveryAI.cancel(requestId));
  window.webContents.once('destroyed',()=>discoveryAI.cancel());
  ipcMain.handle('ai:cancel',(event,requestId)=>{
    if(!mainSender(event)&&!agentSender(event))throw Error('forbidden');
    const job=memoryJobs.get(requestId)||insightJobs.get(requestId);if(job)job.cancelled=true;return workspaceAnalysis.cancel(event.sender.id,requestId)||aiSettings.cancel(requestId)||!!job;
  });
  ipcMain.handle('ai:cancel-stream',event=>{
    if(!mainSender(event)&&!agentSender(event))throw Error('forbidden');
    return aiSettings.cancelLatest();
  });
  handle('ai:semantic-search', async payload=>{const current=store,state=await accessStore(s=>s.readState());const result=await semanticIndex.search(current.directory,state.memos,payload,progress=>{if(window&&!window.isDestroyed())window.webContents.send('ai:semantic-progress',{requestId:payload.requestId,...progress});if(agentFloat?.active)agentFloat.win.webContents.send('ai:semantic-progress',{requestId:payload.requestId,...progress});});if(current!==store||changingLocation)throw Error('数据目录已变化，请重新检索');return result;});
  const localRelatedJobs=new Map();
  handle('ai:local-related-cancel',requestId=>{const job=localRelatedJobs.get(requestId);if(!job)return false;job.cancelled=true;job.worker?.terminate();return true;});
  handle('ai:local-related',async payload=>{const id=payload?.id,requestId=payload?.requestId;if(typeof id!=='string'||!id||id.length>200||typeof requestId!=='string'||requestId.length>100||localRelatedJobs.size>=3||localRelatedJobs.has(requestId))throw Error('本机相关记录计算请求无效或繁忙');const job={cancelled:false,worker:null};localRelatedJobs.set(requestId,job);const current=store;try{const state=await accessStore(s=>s.readState()),anchor=MemoCore.resolveRef(state.memos,id);if(!anchor||anchor.deleted)throw Error('原记录已不可用');const pool=state.memos.filter(m=>!m.deleted&&(m.id===anchor.id||!MemoCore.isDocument(m)));if(pool.reduce((n,m)=>n+String(m.content||'').length,0)>25_000_000)throw Error('本次本机内容计算超出安全内存范围，可使用标签关系或明确启用本机向量检索');const notes=pool.map(m=>({id:m.id,content:m.content,created:m.created,updated:m.updated,references:MemoCore.refsOf(m)}));if(job.cancelled||current!==store||changingLocation)throw Error('本机相关记录计算已停止');const {Worker}=require('node:worker_threads');const result=await new Promise((resolve,reject)=>{const worker=new Worker(path.join(__dirname,'local-related-worker.cjs'),{workerData:{notes,id:anchor.id}});job.worker=worker;worker.once('message',value=>value?.ok?resolve(value.data):reject(Error(value?.message||'本机计算失败')));worker.once('error',reject);worker.once('exit',()=>reject(Error('本机相关记录计算已停止')));job.timeout=setTimeout(()=>{reject(Error('本机相关记录计算超时，请重新打开重试'));worker.terminate();},30000);});if(job.cancelled||current!==store||changingLocation)throw Error('资料库已变化，请重新打开相关记录');return result;}finally{clearTimeout(job.timeout);localRelatedJobs.delete(requestId);job.worker?.terminate();}});
  const topicMapJobs=new Map();
  handle('ai:topic-map-cancel',requestId=>{const job=topicMapJobs.get(requestId);if(!job)return false;job.cancelled=true;semanticIndex.cancel(requestId);job.worker?.terminate();return true;});
  handle('ai:topic-map',async payload=>{const requestId=payload?.requestId,mode=payload?.mode;if(typeof requestId!=='string'||requestId.length>100||!['text','vector'].includes(mode)||topicMapJobs.size>=2||topicMapJobs.has(requestId))throw Error('地图请求无效或正在计算');const job={cancelled:false,worker:null};topicMapJobs.set(requestId,job);const current=store;try{
    const state=await accessStore(s=>s.readState()),notes=state.memos.filter(m=>!m.deleted&&!MemoCore.isDocument(m)&&String(m.content||'').trim()&&Number.isFinite(Date.parse(m.created))).map(m=>({id:m.id,content:m.content,created:m.created,updated:m.updated}));let vectors=null;
    if(mode==='vector'&&notes.length){const result=await semanticIndex.search(current.directory,state.memos,{noteId:notes[0].id,requestId,purpose:'topic-map'},progress=>{if(window&&!window.isDestroyed())window.webContents.send('ai:semantic-progress',{requestId,...progress});});vectors=result.vectors;}
    if(job.cancelled||current!==store||changingLocation)throw Error('主题计算已停止或数据位置已变化');const {Worker}=require('node:worker_threads');const map=await new Promise((resolve,reject)=>{const worker=new Worker(path.join(__dirname,'topic-map-worker.cjs'),{workerData:{notes,vectors}});job.worker=worker;worker.once('message',result=>result?.ok?resolve(result.map):reject(Error(result?.message||'主题计算失败')));worker.once('error',reject);worker.once('exit',code=>{if(code!==0||job.cancelled)reject(Error('主题计算已取消或失败'));});});
    if(job.cancelled||current!==store||changingLocation)throw Error('主题计算已停止或数据位置已变化');const latest=(await accessStore(s=>s.readState())).memos.filter(m=>!m.deleted&&!MemoCore.isDocument(m)&&String(m.content||'').trim()&&Number.isFinite(Date.parse(m.created)));const snapshot=new Map(latest.map(m=>[m.id,m.updated]));if(notes.length!==latest.length||notes.some(m=>snapshot.get(m.id)!==m.updated))throw Error('笔记已变化，请重新计算地图');return map;
  }finally{topicMapJobs.delete(requestId);job.worker?.terminate();}});
  handle('ai:semantic-cancel',requestId=>semanticIndex.cancel(requestId));
  handle('ai:semantic-clear',()=>accessStore(current=>semanticIndex.clear(current.directory)));
  ipcMain.handle('ai:stream', async (event, payload) => {
    if(!mainSender(event)&&!agentSender(event))throw Error('forbidden');
    const requestId = typeof payload?.requestId === 'string' ? payload.requestId : '';
    const emit=delta=>{if(requestId&&!event.sender.isDestroyed())event.sender.send('ai:stream:chunk',{requestId,delta});};
    if(payload?.insight){
      if(payload.chatProvider!==undefined)throw Error('洞察使用默认 AI 服务');
      const I=require('../dist/ai-insights.js'),spec=payload.insight,current=store,job={cancelled:false};
      if(!requestId||requestId.length>100||insightJobs.has(requestId)||insightJobs.size>=2)throw Error('已有洞察请求正在处理或参数无效');
      insightJobs.set(requestId,job);
      const verify=async()=>{if(job.cancelled||event.sender.isDestroyed())throw Error('洞察已取消');if(store!==current||changingLocation)throw Error('数据目录已变化，请重新核对');const state=await accessStore(s=>s.readState()),p=I.verify(state.memos,spec,payload.sourceSnapshot);if(p.scope.range==='anchorSemantic')semanticIndex.verify(spec.semanticTicket,current.directory,state.memos,spec.noteId,p.scope);if(job.cancelled||store!==current)throw Error('洞察已取消或资料库已变化');return p;};
      const progress=(done,total,label)=>{if(!event.sender.isDestroyed())event.sender.send('ai:stream:chunk',{requestId,progress:{done,total,label}});};
      const send=async(system,user,sourceSnapshot,maxTokens,onChunk=()=>{})=>{await verify();const result=await aiSettings.stream({...payload,requestId,strictCompletion:true,sourceSnapshot,maxTokens,messages:[{role:'system',content:system},{role:'user',content:user}]},onChunk,verify);await verify();return result;};
      try{const plan=await verify(),parts=I.batches(plan);if(parts.length<=1){const built=I.requestText(spec.prompt,plan,spec.noteId||'',spec.background??'');const result=await send(I.systemPrompt,built.content,plan.sources,payload.maxTokens,emit);I.validateReport(result.content,plan);return result;}
        const evidence=[];let analyzed=0;for(const [i,b] of parts.entries()){progress(i,parts.length+1,'正在分析 '+plan.sources.length+' 条笔记'+(analyzed?' · 已分析 '+analyzed+' 条':''));const result=await send(I.batchPrompt,I.batchText(spec.prompt,plan,b,spec.background??''),b.sources,2500);evidence.push(I.validateBatch(result.content,b));analyzed+=b.sources.length;}
        progress(parts.length,parts.length+1,'全部笔记已分析，正在整理洞察');const allowed=new Set(evidence.flatMap(x=>x.ids));if(!allowed.size)throw Error('现有笔记没有足够的相关证据，请尝试其他视角或范围。');const result=await send(I.systemPrompt,I.synthesisText(spec.prompt,plan,evidence,spec.background??''),[],payload.maxTokens,emit);I.validateReport(result.content,plan,allowed);progress(parts.length+1,parts.length+1,'洞察已完成');return result;
      }finally{insightJobs.delete(requestId);}
    }
    const verify=payload?.sourceSnapshot!==undefined?async()=>{const state=await accessStore(current=>current.readState());require('../dist/ai-context.js').validateWire(state.memos,payload.sourceSnapshot,payload.messages);}:null;
    try{return await aiSettings.stream(payload,emit,verify,payload?.chatRequest===true&&Array.isArray(payload.sourceSnapshot));}catch(error){if(payload?.sourceSnapshot!==undefined&&typeof error?.partialContent==='string'&&error.partialContent.trim())return {error:String(error.message||error).slice(0,300),partialContent:error.partialContent.slice(0,60000)};throw error;}
  });
  ipcMain.handle('ai:agent', async (event, payload) => {
    if(!mainSender(event)&&!agentSender(event))throw Error('forbidden');
    const requestId = typeof payload?.requestId === 'string' ? payload.requestId : '';
    if(!Array.isArray(payload?.sourceSnapshot)||!payload.sourceSnapshot.length)throw Error('请先选择允许 AI 检索的资料范围');
    let scoped=[];return runAgent(aiSettings, payload, async query => MemoCore.semanticSearch(scoped,query,{limit:5}).map(({memo})=>({id:memo.id,created:memo.created,content:String(memo.content||'').slice(0,1000)})), value=>{if(requestId&&!event.sender.isDestroyed())event.sender.send('ai:agent:event',{requestId,...value});},async()=>{
      const state=await accessStore(current=>current.readState());require('../dist/ai-context.js').validate(state.memos,payload.sourceSnapshot);scoped=payload.sourceSnapshot.map(source=>({id:source.id,created:source.created,updated:source.updated,content:source.text,html:'',deleted:false,images:[]}));return {total:scoped.length,included:scoped.length,truncated:payload.sourceSnapshot.some(source=>source.truncated),notes:scoped};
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
  handle('desktop:backup-restore-ai-tasks',async request=>{if(changingLocation||closeRequested||updatePreparing||installApproved)throw Error('请等待当前操作结束');const current=store,engine=tasksFor(current);if(engine.ticking||engine.running)throw Error('请先停止执行中的 AI 定时任务再恢复');changingLocation=true;try{const result=await engine.lock(()=>current.restoreAiTaskBackup(request));engine.initialized=false;if(!window.isDestroyed())window.webContents.send('ai:tasks-changed');if(agentFloat?.active)agentFloat.win.webContents.send('ai:tasks-changed');return result;}finally{changingLocation=false;}});
  handle('desktop:backup-restore-ai-memory',request=>{if(agentFloat?.active||memoryJobs.size)throw Error('请先关闭独立 Agent 或停止记忆生成，再恢复记忆');return accessStore(current=>current.restoreAiMemoryBackup(request));});
  handle('desktop:backup-restore-ai-conversations', request => {if(agentFloat?.active)throw Error('请先关闭独立 Agent 窗口再恢复对话记录');return accessStore(current => current.restoreAiConversationBackup(request));});
  handle('desktop:backup-restore', async request => { const result=await accessStore(current => current.restoreBackup(request));noteWindows.notify();composeWindow.notifyPreferences();return result; });
  handle('memo:purge', async ids => { const next=await accessStore(current => current.purge(ids));noteWindows.notify();return next; });
  handle('desktop:storage-info', () => accessStore(current => current.storageInfo()));
  handle('desktop:cleanup-attachments', names => accessStore(current => current.cleanupAttachments(names)));
  handle('desktop:attachment-info', () => accessStore(current => current.attachmentInfo()));
  const backupTimer=setInterval(()=>{if(!changingLocation&&!updatePreparing&&!installApproved)store.autoBackup().catch(()=>{});},60000);
  window.once('closed',()=>clearInterval(backupTimer));
  handle('desktop:change-data', async () => {
    if(agentFloat?.active)throw Error('请先关闭独立 Agent 窗口再迁移数据');
    if(taskEngines.get(store)?.ticking)throw Error('AI 定时任务正在执行，请完成或停止任务后再迁移数据');
    if(local.isOpen())throw Error('请先关闭正在编辑的本地文件');
    if (composeWindow.hasOpenWindows()) throw Error('请先保存并关闭新建笔记窗口');
    if (changingLocation || closeRequested || updatePreparing || installApproved) throw Error('请等待当前操作结束');
    changingLocation = true;
    try {
      const selected = await dialog.showOpenDialog(window, { title: '选择专用空文件夹，现有笔记将自动复制到这里', defaultPath: store.directory, properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'] });
      if (selected.canceled || !selected.filePaths?.length) return { changed: false, directory: store.directory };
      await taskEngines.get(store)?.tail;
      const result = await location.moveTo(selected.filePaths[0]);
      store = location.store;
      return result;
    } finally { changingLocation = false; }
  });
  handle('desktop:info', async () => {
    let lastBackup = '';
    try { lastBackup = JSON.parse(await fs.readFile(path.join(userDirectory, 'backup-history.json'), 'utf8')).lastBackup || ''; } catch {}
    return { version: app.getVersion(), build: readBuildIdentity(), directory: store.directory, warning: store.warning, repository: REPOSITORY, lastBackup, closeToTray, trayAction, newNoteCloseAfterPublish, diagnosticsEnabled, globalShortcuts:shortcutRegistry?.snapshot()||[], autoLaunchSupported:app.isPackaged&&process.platform==='win32',autoLaunch:app.isPackaged&&process.platform==='win32'?app.getLoginItemSettings({path:process.execPath}).openAtLogin:false };
  });
  handle('desktop:retry-shortcuts',()=>{const statuses=shortcutRegistry?.registerUnavailable()||[];updateShortcutTooltip(statuses);return statuses;});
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
  tray.setToolTip('Fomo · 托盘新建笔记');
  updateShortcutTooltip=statuses=>tray.setToolTip(statuses.find(item=>item.id==='capture')?.state==='registered'?'Fomo · Ctrl+Shift+N 新建笔记':'Fomo · 托盘新建笔记');
  const showMain=()=>showMainWindow();
  const openSettings=()=>{if(showMain())window.webContents.send('desktop:settings');};
  const quitApp=()=>{explicitQuit=true;if(window&&!window.isDestroyed())window.close();else app.quit();};
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '本地 Markdown', click: () => local.open().catch(error=>dialog.showErrorBox('无法打开本地写作',error.message)) },
    { label: '文稿库', click: () => {if(showMain())window.webContents.send('desktop:show-documents');} },
    { label: '新建文稿', click: () => composeWindow.newWindow(null,{}).catch(error=>dialog.showErrorBox('无法新建文稿',error.message)) },
    { label: '新建笔记', accelerator: 'Ctrl+Shift+N', click: () => composeWindow.open() },
    { label: '打开主界面', accelerator: 'Ctrl+Shift+O', click: showMain },
    { label: '偏好设置', accelerator: 'Ctrl+,', click: openSettings },
    { type: 'separator' },
    { label: '退出', accelerator: 'Ctrl+Q', click: quitApp }
  ]));
  tray.on('click', () => {if(trayAction==='compose')composeWindow.toggle();else if(trayAction==='main')showMain();});
  shortcutRegistry=new GlobalShortcutRegistry({bridge:globalShortcut,bindings:[{id:'capture',accelerator:'CommandOrControl+Shift+N',action:()=>composeWindow.open()},{id:'main',accelerator:'CommandOrControl+Shift+O',action:showMain},{id:'settings',accelerator:'CommandOrControl+,',action:openSettings},{id:'quit',accelerator:'CommandOrControl+Q',action:quitApp},{id:'focus',accelerator:'CommandOrControl+Alt+N',action:focusEditor}],onConflict:()=>diagnostics.record('shortcut.conflict'),onActionFailure:(_id,error)=>{diagnostics.record('shortcut.action-failed',{code:error?.code});if(mainAvailable())window.webContents.send('desktop:shortcut-failed');}});
  updateShortcutTooltip(shortcutRegistry.registerUnavailable());
  window.once('ready-to-show', () => { window.show(); });
  await window.loadURL(HOME);
  noteLinkReady=true;
  if(app.isPackaged&&shortcutRegistry.snapshot().some(item=>item.state!=='registered'))window.webContents.send('desktop:shortcut-conflict');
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
