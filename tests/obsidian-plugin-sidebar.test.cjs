'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const orig=Module._load;
class ItemView{} class Modal{open(){}} class Plugin{} class PluginSettingTab{} class Setting{} class Notice{} class FuzzySuggestModal{open(){}} class TFile{constructor(path){this.path=path;}} class TFolder{constructor(path){this.path=path;}}
const markdownRenderer={render:async(app,markdown,el)=>{el.setText(markdown);}};
Module._load=function(request,...args){if(request==='obsidian')return {Plugin,ItemView,Modal,PluginSettingTab,Setting,Notice,MarkdownRenderer:markdownRenderer,TFile,TFolder,FuzzySuggestModal};return orig.call(this,request,...args);};
let PluginClass;try{PluginClass=require('../obsidian-plugin/fomo/main.js');}finally{Module._load=orig;}

function fakeDom(){
 const make=tag=>{
  const node={tagName:tag,children:[],text:'',value:'',disabled:false,hidden:false,style:{},attrs:{},className:'',
   classList:{_set:new Set(),add(name){this._set.add(name);},remove(name){this._set.delete(name);},contains(name){return this._set.has(name);},toggle(name,force){const on=force===undefined?!this._set.has(name):!!force;on?this._set.add(name):this._set.delete(name);return on;}},
   setText(value){this.text=String(value);},
   setAttribute(name,value){this.attrs[name]=String(value);},
   getAttribute(name){return this.attrs[name];},
   addClass(name){this.className=(this.className+' '+name).trim();},
   empty(){this.children.length=0;},
   createEl(childTag,options={}){const child=make(childTag);child.className=options.cls||'';for(const token of child.className.split(' ').filter(Boolean))child.classList._set.add(token);if(options.attr)for(const [name,value] of Object.entries(options.attr))child.attrs[name]=String(value);if(options.text!==undefined)child.text=String(options.text);this.children.push(child);return child;},
   createDiv(options={}){return this.createEl('div',options);},
   createSpan(options={}){return this.createEl('span',options);},
   querySelector(){return null;},
   querySelectorAll(){return [];},
   get ownerDocument(){return {createTreeWalker:()=>({nextNode:()=>false})};}
  };
  return node;
 };
 return make('div');
}
const collect=(node,cls,out=[])=>{for(const child of node.children||[]){if((child.className||'').split(' ').includes(cls))out.push(child);collect(child,cls,out);}return out;};
const flush=()=>new Promise(resolve=>setTimeout(resolve,20));

function setup(notes){
 const {encode}=PluginClass._test;
 const files=notes.map(note=>{const file=new TFile('Fomo/'+note.id+'.md');file.text=encode(note);return file;});
 const vault={getMarkdownFiles:()=>files,cachedRead:async file=>file.text,read:async file=>file.text,getAbstractFileByPath:()=>null,adapter:{getBasePath:()=>null}};
 const view=new PluginClass._test.CardsView({}, {folder:()=>'Fomo'});
 view.app={vault};
 view.contentEl=fakeDom();
 view.drawShell();
 return view;
}

test('sidebar renders brand, statistics, heatmap and tag order from Fomo notes',async()=>{
 const view=setup([
  {id:'a',created:'2026-11-25T09:00:00.000Z',content:'#工作 第一条'},
  {id:'b',created:'2026-11-26T09:00:00.000Z',content:'#工作 #想法 第二条'},
  {id:'c',created:'2026-11-26T10:00:00.000Z',content:'没有标签的第三条'}
 ]);
 await view.render();
 assert.equal(view.noteStat.text,'3');
 assert.equal(view.tagStat.text,'2');
 assert.equal(view.count.text,'3 条');
 assert.equal(view.title.text,'全部笔记');
 const brand=collect(view.contentEl,'fomo-brand');
 assert.equal(brand.length,1);
 assert.match(brand[0].innerHTML,/fomo-brand-word/);
 const tags=collect(view.contentEl,'fomo-tag').map(node=>collect(node,'fomo-tag-name')[0].text);
 assert.deepEqual(tags,['工作','想法']);
 const cells=collect(view.contentEl,'fomo-heat-cell');
 assert.equal(cells.length,70);
 const enabled=cells.filter(cell=>!cell.disabled);
 assert.equal(enabled.length,2,'two days with notes are selectable');
});

test('tag and heatmap filters narrow the stream and can be cleared',async()=>{
 const view=setup([
  {id:'a',created:'2026-11-25T09:00:00.000Z',content:'#工作 第一条'},
  {id:'b',created:'2026-11-26T09:00:00.000Z',content:'#工作 #想法 第二条'}
 ]);
 await view.render();
 const tagButton=collect(view.contentEl,'fomo-tag').find(node=>collect(node,'fomo-tag-name')[0].text==='想法');
 tagButton.onclick();await flush();
 assert.equal(view.tagFilter,'想法');
 assert.equal(view.title.text,'#想法');
 assert.equal(view.count.text,'1 条');
 const activeTag=collect(view.contentEl,'fomo-tag').find(node=>collect(node,'fomo-tag-name')[0].text==='想法');
 assert.ok(activeTag.classList.contains('is-active'));
 tagButton.onclick();await flush();
 assert.equal(view.tagFilter,null);
 assert.equal(view.count.text,'2 条');
 const day=collect(view.contentEl,'fomo-heat-cell').find(cell=>!cell.disabled&&cell.getAttribute('aria-label').startsWith('2026-11-25'));
 assert.ok(day,'the first note day is selectable');
 day.onclick();await flush();
 assert.equal(view.dateFilter,'2026-11-25');
 assert.equal(view.count.text,'1 条');
 assert.equal(view.heatReset.hidden,false);
 collect(view.contentEl,'fomo-heat-reset')[0].onclick();await flush();
 assert.equal(view.dateFilter,null);
 assert.equal(view.count.text,'2 条');
 assert.equal(view.heatReset.hidden,true);
});

test('scope navigation switches starred and all notes without losing tag state grammar',async()=>{
 const view=setup([
  {id:'a',created:'2026-11-20T09:00:00.000Z',content:'#工作 第一条',starred:true},
  {id:'b',created:'2026-11-26T09:00:00.000Z',content:'#工作 第二条'}
 ]);
 await view.render();
 collect(view.contentEl,'fomo-nav-item').find(node=>node.text==='只看收藏').onclick();await flush();
 assert.equal(view.starredOnly,true);
 assert.equal(view.title.text,'只看收藏');
 assert.equal(view.count.text,'1 条');
 collect(view.contentEl,'fomo-nav-item').find(node=>node.text==='全部笔记').onclick();await flush();
 assert.equal(view.starredOnly,false);
 assert.equal(view.count.text,'2 条');
});

