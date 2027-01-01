'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path'),fs=require('node:fs');
const {manifest,rendererSource}=require('../desktop/workspace-contract.cjs');
const root=path.resolve(__dirname,'..');
test('workspace contract is built from actual backend sources and rejects mixed versions',async()=>{
 const expected=manifest(root),sandbox={};vm.runInNewContext(fs.readFileSync(path.join(root,'dist/workspace-contract.js'),'utf8'),sandbox);
 const contract=sandbox.FomoWorkspaceContract;
 assert.equal(contract.expected.fingerprint,expected.fingerprint);assert.equal(contract.expected.protocol,expected.protocol);
 const methods={workspaceAction(){},workspaceEditPreview(){},workspaceEditGenerate(){},workspaceEditApply(){},workspaceEditUndo(){},workspaceEditCancel(){},workspaceFullPreview(){},workspaceFullRequest(){},workspaceTopics(){},agentLocalQuery(){}};
 assert.equal(await contract.check(methods),false);
 assert.equal(await contract.check({...methods,workspaceCapabilities:async()=>({...expected,fingerprint:'old'})}),false);
 assert.equal(await contract.check({...methods,workspaceCapabilities:async()=>({...expected,protocol:0})}),false);
 assert.equal(await contract.check({...methods,workspaceCapabilities:async()=>{throw Error('missing IPC')}}),false);
 const matching={...methods,workspaceCapabilities:async()=>expected};
 assert.equal(await contract.check(matching),true);
 assert.equal(await contract.check(matching,'writing'),true);
 assert.equal(await contract.check({...matching,agentLocalQuery:undefined},'writing'),false);
 assert.equal(await contract.check({...matching,workspaceAction:undefined}),false);
});
