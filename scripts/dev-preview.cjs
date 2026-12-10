'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const electron = require('electron');
const root = path.resolve(__dirname, '..');
const env = { ...process.env, WRITEOOM_DEV_PREVIEW: '1' };
delete env.ELECTRON_RUN_AS_NODE;
console.log('正在从源码启动 Fomo 开发版；界面文件更改后会自动刷新。');
const child = spawn(electron, ['.'], { cwd: root, stdio: 'inherit', env });
child.on('error', error => { console.error('无法启动 Electron：' + error.message); process.exitCode = 1; });
child.on('exit', (code, signal) => {
  if (code && code !== 0) console.error(`开发版已退出：代码 0x${(code >>> 0).toString(16).toUpperCase().padStart(8, '0')}。`);
  if (signal) console.error('开发版被信号终止：' + signal);
  process.exitCode = code ?? (signal ? 1 : 0);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
