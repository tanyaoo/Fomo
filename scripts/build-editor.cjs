'use strict';
const path=require('node:path');
const fs=require('node:fs'),root=path.resolve(__dirname,'..');
const updaterEntry=path.join(root,'node_modules/electron-updater/out/main.js');
const expectedUpdaterYaml=require('../package.json').overrides['electron-updater']['js-yaml'];
const actualUpdaterYaml=require(require.resolve('js-yaml/package.json',{paths:[path.dirname(updaterEntry)]})).version;
if(actualUpdaterYaml!==expectedUpdaterYaml)throw Error('Updater YAML dependency mismatch; install the locked dependencies in an isolated node_modules before building. Expected '+expectedUpdaterYaml+', observed '+actualUpdaterYaml);
const expectedUpdaterSemver=require('../package.json').overrides['semver@^7.0.0'];
const actualUpdaterSemver=require(require.resolve('semver/package.json',{paths:[path.dirname(updaterEntry)]})).version;
if(actualUpdaterSemver!==expectedUpdaterSemver)throw Error('Updater semver dependency mismatch; install the locked dependencies before building. Expected '+expectedUpdaterSemver+', observed '+actualUpdaterSemver);
require('./build-font.cjs');
const result=require('esbuild').buildSync({entryPoints:[path.join(root,'src/editor.js')],outfile:path.join(root,'dist/editor.js'),bundle:true,format:'iife',platform:'browser',target:'chrome120',minify:true,metafile:true,legalComments:'inline',banner:{js:'/* WriteBoom structured editor. ProseMirror and dependencies: MIT; see THIRD-PARTY-NOTICES.md. */'}});
require('esbuild').buildSync({entryPoints:[path.join(__dirname,'../src/workspace-ui.js')],outfile:path.join(__dirname,'../dist/interactions.js'),bundle:true,format:'iife',platform:'browser',target:'chrome120',minify:false});
require('esbuild').buildSync({entryPoints:[path.join(__dirname,'../src/note-viewer.js')],outfile:path.join(__dirname,'../dist/note.js'),bundle:true,format:'iife',platform:'browser',target:'chrome120',minify:false});
require('esbuild').buildSync({entryPoints:[path.join(root,'src/writing-markdown.cjs')],outfile:path.join(root,'desktop/writing-markdown.cjs'),bundle:true,platform:'node',format:'cjs',target:'node24',minify:true,legalComments:'inline'});
const packages=new Set();
const updaterResult=require('esbuild').buildSync({entryPoints:[updaterEntry],outfile:path.join(root,'desktop/updater-runtime.cjs'),bundle:true,platform:'node',format:'cjs',target:'node24',external:['electron','original-fs'],minify:true,metafile:true,legalComments:'inline'});
Object.assign(result.metafile.inputs,updaterResult.metafile.inputs);
for(const input of Object.keys(result.metafile.inputs)){
  if(!input.includes('node_modules/'))continue;
  let directory=path.dirname(path.resolve(input));
  while(directory!==path.dirname(directory)&&!fs.existsSync(path.join(directory,'package.json')))directory=path.dirname(directory);
  packages.add(directory);
}
const notice=path.join(root,'THIRD-PARTY-NOTICES.md'),marker='\n<!-- STRUCTURED EDITOR DEPENDENCIES -->';
let text=fs.readFileSync(notice,'utf8').split(marker)[0]+marker+'\n';
for(const directory of [...packages].sort()){
  const info=JSON.parse(fs.readFileSync(path.join(directory,'package.json'),'utf8'));
  const license=['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT.txt','license'].map(name=>path.join(directory,name)).find(file=>fs.existsSync(file));
  if(!license&&info.name!=='lazy-val')throw Error('缺少依赖许可：'+info.name);
  text+='\n## '+info.name+' '+info.version+'\n\n'+(license?fs.readFileSync(license,'utf8').trim().split('\n').map(line=>line.trimEnd()).join('\n'):'Package metadata declares MIT; author: Vladimir Krivosheev. The published package omits a LICENSE file. Source: https://github.com/develar/lazy-val.\n\n'+fs.readFileSync(path.join(root,'node_modules/electron-updater/LICENSE'),'utf8').trim())+'\n';
}
fs.writeFileSync(notice,text);
const workspaceContract=require('../desktop/workspace-contract.cjs');
fs.writeFileSync(path.join(root,'dist/workspace-contract.js'),workspaceContract.rendererSource(workspaceContract.manifest(root)));
