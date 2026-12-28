'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=require('../scripts/ui-icons.cjs');
test('operational icons share the main composer geometry and inherited theme color',()=>{
 for(const [name,svg] of Object.entries(source)){
  assert.match(svg,/viewBox="0 0 18 18"/,name);assert.match(svg,/stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/,name);
  assert.match(svg,/aria-hidden="true" focusable="false"/,name);assert.ok(svg.includes('data-ui-icon="'+name+'"'),name);
  assert.ok(!/fill="#|stroke="#|<script/i.test(svg),name);
 }
 const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/icons.js'),'utf8'),context);
 for(const [key,value] of Object.entries(require('../scripts/toolbar-icons.json')))assert.equal(context.window.memoIcons[key],value,key);
 for(const name of ['sidebarTrash','sidebarReview','sidebarMoon','sidebarSun','sidebarDocument','fileText','moon','sun','settings','external','pin','folder','folderPlus','sortOrder','multiSelect','filter','close','upload'])assert.equal(context.window.memoIcons[name],source[name],name);
});
