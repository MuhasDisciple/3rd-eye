'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),test=require('node:test');
const {init}=require('../workspace/init.cjs');
const {evidence}=require('../workspace/proof.cjs');
const make=t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'workspace-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 return root;
};
test('Workspace setup fails closed before writing for duplicate, malformed and missing workflow IDs',async t=>{
 const root=make(t);
 for(const bad of [[],['x','x'],['-foo..'],['a b'],['']])await assert.rejects(init(root,bad,()=>{throw Error('unexpected query')}),/distinct/);
 for(const row of [{id:'a',missing:true},{id:'a',isArchived:1},{id:'b'}])
   await assert.rejects(init(root,['a'],async()=>[row]),/Missing/);
 assert.deepEqual(fs.readdirSync(root),[]);
});
test('Generate a private connection to the chosen IDs and never overwrite it silently',async t=>{
 const root=make(t);
 const lookup=async ids=>ids.map(id=>({id,name:'Example '+id,versionId:'v1',runs:15,last:{status:'success'}}));
 const result=await init(root,['A1','B2'],lookup);
 const read=f=>JSON.parse(fs.readFileSync(path.join(root,f+'.json'),'utf8'));
 assert.equal(new Set(Object.values(result)).size,4);
 const morning=read('import/13-Morning');
 assert.equal(morning.id,result.morning);
 assert.equal(morning.active,false);
 assert.ok(morning.nodes.every(n=>!n.type.endsWith('Trigger')||n.type.endsWith('.manualTrigger')));
 assert.deepEqual(read('links').map(w=>w.id),['A1','B2']);
 assert.equal(read('links')[0].last,undefined);
 assert.equal(evidence(read('google'),new Date().toISOString()).decision.route,'review');
 const w=read('import/11-Workspace');
 assert.equal(w.active,false);assert.equal(w.id,result.desk);
 assert.equal(w.nodes.find(n=>n.type.endsWith('.executeWorkflow')).parameters.workflowId.value,read('import/09-Gate').id);
 const requests=w.nodes.filter(n=>n.type.endsWith('.httpRequest'));
 assert.equal(requests.length,1);
 assert.equal(requests[0].parameters.method,'GET');
 assert.equal(requests[0].parameters.url,'http://host.docker.internal:41731/reader/'+fs.readFileSync(path.join(root,'reader.txt'),'utf8'));
 await assert.rejects(init(root,['A1'],lookup),/already exists/);
 assert.deepEqual(read('ids'),result);
});
