'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {graph}=require('../src/graphs.cjs');
const {buildMorning}=require('../workspace/morning-flow.cjs');
const {morning}=require('../src/morning.cjs');
function base(){
 const g=graph('Scan');
 g.start();g.code('Read linked workflow history',200,'return []');
 g.code('Run 3rd Eye Gate',400,'return []');
 g.code('Review monitored runs',600,'return []');
 return {...g.result(),id:'original'};
}
test('The private manual workflow matches the UI and refuses a stale receipt',()=>{
 const original=base(),copy=buildMorning(original,'unpublished','Alex');
 assert.equal(original.nodes.length,4);
 const fn=new Function('$input','$',copy.nodes.find(n=>n.name==='Read morning brief').parameters.jsCode);
 const at=new Date().toISOString(),snapshot={at,workflows:[{id:'1',name:'Example',
   state:'older version',change:'Dispatch previously used two lookup fields. It now uses one.',last:{id:1}}]};
 const decision={route:'review',checkedAt:at,results:[]};
 const input=json=>({first:()=>({json})});
 const go=run=>fn(input(run),name=>input(name==='Run 3rd Eye Gate'?decision:snapshot))[0].json;
 const r=go(decision);
 assert.deepEqual(r.briefing,morning({...snapshot,decision},at,'Alex'));
 assert.ok(r.briefing.items.some(i=>i.draft.includes('two lookup fields')));
 assert.equal(r.briefing.send,false);
 assert.throws(()=>go({...decision,route:'clear'}),/Gate result changed/);
 assert.throws(()=>go({...decision,checkedAt:'2020-01-01'}),/Gate result changed/);
});
test('Morning copy refuses ID collisions, published inputs and non-manual triggers',()=>{
 const original=base();
 assert.throws(()=>buildMorning(original,'original'),/fresh/);
 assert.throws(()=>buildMorning({...original,active:true},'another'),/manual/);
 original.nodes[0].type='n8n-nodes-base.scheduleTrigger';
 assert.throws(()=>buildMorning(original,'another'),/manual/);
});
