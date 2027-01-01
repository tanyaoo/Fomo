'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('UI standard is the single repository design contract and each renderer loads shared tokens',()=>{
 const doc=read('docs/fomo-ui-standard.md'),agents=read('AGENTS.md');
 assert.match(doc,/唯一执行标准/);assert.match(agents,/docs\/fomo-ui-standard\.md/);
 for(const page of ['index','note','compose','float'])assert.match(read('dist/'+page+'.html'),/href=["']tonal-surfaces\.css["']/);
 for(const file of ['docs/ux-audit-checklist.md','docs/development-workflow.md','.github/PULL_REQUEST_TEMPLATE.md'])assert.match(read(file),/fomo-ui-standard\.md/);
});
test('shared quantitative role scale is stable and migrated chat does not invent visual tokens',()=>{
 const css=read('dist/tonal-surfaces.css'),expected={'font-footnote':'11px','font-meta':'12px','font-label':'13px','font-body':'14px','font-section':'16px','font-title':'20px','line-control':'1.4','line-body':'1.65','line-reading':'1.75','weight-body':'400','weight-label':'500','weight-title':'600','space-4':'4px','space-8':'8px','space-12':'12px','space-16':'16px','space-20':'20px','space-24':'24px','space-32':'32px','icon':'16px','hit-tight':'24px','hit-icon':'28px','hit-field':'32px','hit-action':'36px','header':'44px','radius-group':'8px'};
 for(const [role,value] of Object.entries(expected))assert.ok(css.includes('--ui-'+role+':'+value+';'),role+' visual role changed; update the documented design contract and evidence first');
 const shared=read('dist/cards.css'),parts=shared.split('/* FOMO UI standard v1.0 — chat component contract.');
 assert.equal(parts.length,2,'one canonical migrated chat component recipe');
 const chat=parts[1]+'\n'+read('dist/ai-chat-shell.css');for(const page of ['index','note','compose'])assert.match(read('dist/'+page+'.html'),/href=["']ai-chat-shell\.css["']/);assert.doesNotMatch(chat,/font-size:\s*\d+(?:\.\d+)?px/);assert.doesNotMatch(chat,/border-radius:\s*\d+px/);assert.doesNotMatch(chat,/(?:background|color):\s*#[0-9a-f]{3,8}\b/i);
 for(const role of ['font-body','font-label','font-title','radius-panel','hit-icon','hit-tight','motion-fast'])assert.ok(chat.includes('var(--ui-'+role),role);
});


test('all ten documented UX contracts have real scripts and mapped release coverage without duplicate release runs',()=>{
 const {contracts,releaseContractReport}=require('../scripts/ux-contracts.cjs'),doc=read('docs/fomo-ui-standard.md'),pkg=JSON.parse(read('package.json')),release=read('scripts/test-release.cjs');
 assert.deepEqual(contracts.map(c=>c.id),Array.from({length:10},(_,i)=>'UX'+String(i+1).padStart(2,'0')));
 for(const c of contracts){assert.match(doc,new RegExp(c.id+' '));assert.ok(c.observe.length>=3);assert.ok(c.checks.length>=3);for(const check of c.checks){const command=pkg.scripts[check];assert.match(command,/^node scripts\/[\w-]+\.cjs$/);assert.ok(fs.existsSync(path.join(__dirname,'..',command.slice(5))),check);assert.ok(release.includes("'"+check+"'"),check+' must be part of release gate');}for(const e of c.extra)assert.ok(fs.existsSync(path.join(__dirname,'..','scripts',e+'.cjs')),e);}
 const all=[...new Set(contracts.flatMap(c=>c.checks))].map(check=>({check,passed:true}));
 assert.ok(releaseContractReport(all).every(x=>x.automated&&x.remainingEvidence.length>=3));
 const missing=releaseContractReport(all.filter(r=>r.check!=='test:ux-latency'));assert.ok(missing.some(g=>g.id==='UX03'&&!g.automated&&g.missing.includes('test:ux-latency')));
 const failed=releaseContractReport(all.map(r=>r.check==='test:feedback'?{...r,passed:false}:r));assert.ok(failed.some(g=>g.id==='UX08'&&!g.automated&&g.failed.includes('test:feedback')));
 assert.equal(pkg.scripts['test:ux-contract'],'node scripts/test-ux-contract.cjs');
});
