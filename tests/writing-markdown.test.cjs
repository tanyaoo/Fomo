'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fromMarkdown,toMarkdown}=require('../src/writing-markdown.cjs');
test('Markdown round trip preserves headings, emphasis, links, lists, quotes and fenced code',()=>{
 const input='<h1>标题</h1><p>正文 <strong>重点</strong> <em>斜体</em> <a href="https://example.com/a?q=1&amp;b=2">来源</a> <code>x`y</code></p><blockquote><p>引用</p></blockquote><ol start="3"><li><p>第一项</p><ul><li><p>嵌套</p></li></ul></li><li><p>第二项</p></li></ol><pre><code>const x = `code`;</code></pre><hr>';
 const md=toMarkdown(input),parsed=fromMarkdown(md);
 assert.match(md,/^# 标题/);assert.match(md,/\*\*重点\*\*/);assert.match(parsed.html,/<h1>标题<\/h1>/);assert.match(parsed.html,/<strong>重点<\/strong>/);assert.match(parsed.html,/<code>x`y<\/code>/);assert.match(parsed.html,/href="https:\/\/example.com\/a\?q=1&amp;b=2"/);assert.match(parsed.html,/<ol start="3">/);assert.match(parsed.html,/<blockquote>/);assert.match(parsed.html,/<pre><code>const x/);assert.match(parsed.html,/<hr>/);
 assert.equal(toMarkdown(parsed.html),md);
});
test('portable embedded images preserve their exact position and internal references round trip',()=>{
 const image='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
 const html='<p>前文</p><p><img data-image-index="0"></p><p>后文</p><p><a data-memo-id="memo-a" href="fomo://note/memo-a">↗ 引用来源</a></p>';
 const md=toMarkdown(html,{images:[image]}),parsed=fromMarkdown(md);
 assert.ok(md.indexOf('前文')<md.indexOf('![')&&md.indexOf('![')<md.indexOf('后文'));assert.deepEqual(parsed.images,[image]);assert.match(parsed.html,/data-image-index="0"/);assert.match(parsed.html,/data-memo-id="memo-a"/);
 assert.ok(toMarkdown('',{content:'旧笔记',images:[image]}).includes(image));
});
test('Markdown import never executes raw HTML, loads remote files or silently consumes unsupported tables',()=>{
 const parsed=fromMarkdown('<script>alert(1)</script>\n\n[bad](javascript:alert(1))\n\n![远程图片](https://example.com/a.png)\n\n[normal](https://example.com)');
 assert.doesNotMatch(parsed.html,/<script|href="javascript:|<img src=/);assert.equal(parsed.images.length,0);assert.equal(parsed.warnings.length,1);assert.match(parsed.html,/https:\/\/example.com\/a.png/);
 assert.throws(()=>fromMarkdown('| 项目 | 值 |\n| --- | --- |\n| A | 1 |'),/表格/);
 const table=fromMarkdown('| 项目 | 值 |\n| --- | --- |\n| A | 1 |',{tables:true}).html;assert.match(table,/<table>/);assert.equal(toMarkdown(table),'| 项目 | 值 |\n| --- | --- |\n| A | 1 |');
});
test('literal Markdown punctuation and emphasis whitespace are preserved',()=>{
 const html='<p>#标签 *原始符号* [普通文字] \\路径</p><p><strong> 有空格 </strong>结束</p>';
 const parsed=fromMarkdown(toMarkdown(html));assert.match(parsed.html,/#标签 \*原始符号\* \[普通文字\]/);assert.match(parsed.html,/<strong>有空格<\/strong>/);
});
test('task list state survives Markdown import and export without changing ordinary lists',()=>{
 const md='- [ ] 待办\n- [x] 已完成\n\n普通段落\n\n- 普通列表';
 const parsed=fromMarkdown(md);
 assert.match(parsed.html,/<ul data-task-list="true">/);
 assert.match(parsed.html,/<li data-task-item="true" data-checked="false">待办<\/li>/);
 assert.match(parsed.html,/<li data-task-item="true" data-checked="true">已完成<\/li>/);
 assert.match(parsed.html,/<ul><li>普通列表<\/li><\/ul>/);
 assert.equal(toMarkdown(parsed.html),md);
});
test('table column alignment survives Markdown export',()=>{
 const source='| 左 | 中 | 右 |\n| --- | :---: | ---: |\n| A | B | C |';
 assert.equal(toMarkdown(fromMarkdown(source,{tables:true}).html),source);
});

test('resized images in one row preserve each occurrence, caption and bounded width',()=>{
 const image='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
 const layout='<p><img data-image-index="0" alt="第一张" data-image-width="35"><img data-image-index="1" alt="第二张" data-image-width="65"></p>';
 const md=toMarkdown(layout,{images:[image,image]}),parsed=fromMarkdown(md);
 assert.deepEqual(parsed.images,[image,image]);assert.match(parsed.html,/<p><img data-image-index="0" alt="第一张" data-image-width="35"><img data-image-index="1" alt="第二张" data-image-width="65"><\/p>/);
 assert.equal(toMarkdown(parsed.html,{images:parsed.images}),md);
 const invalid=fromMarkdown('![坏尺寸]('+image+' "fomo-width:101")');
 assert.doesNotMatch(invalid.html,/data-image-width/);
});
