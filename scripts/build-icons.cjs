'use strict';
// Shared original 18-unit outline shapes; preserve the reference composer glyphs.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const glyphs=require('./ui-icons.cjs');
const toolbar=JSON.parse(fs.readFileSync(path.join(root,'scripts/toolbar-icons.json'),'utf8'));
const icons={...glyphs,...toolbar};
for(const name of ['bold','underline','highlight'])icons['format'+name[0].toUpperCase()+name.slice(1)]=glyphs[name];
fs.writeFileSync(path.join(root,'dist/icons.js'),'// Fomo shared UI glyphs and original composer reference icons. See THIRD-PARTY-NOTICES.md.\nwindow.memoIcons='+JSON.stringify(icons)+';\n');
