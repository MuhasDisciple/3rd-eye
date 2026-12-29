'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {bridge} = require('../src/bridge.cjs');

const now = '2026-11-20T16:00:00Z';
const quote = 'We will deliver an accessible report by November 18.';
const account = {kind:'byo', id:'byo', name:'Fictional Studio'};
const evidence = {account, syntheticData:false, analysis:{
  account, asOf:now, sources:[{id:'S1',accountId:'byo',text:'Meeting transcript. '+quote}],
  commitments:[{id:'C1',title:'Accessible report',owner:null,dueDate:'2026-11-18',intent:'committed',
    evidence:[{sourceId:'S1',quote}],verdict:'overdue',reason:'No confirmation.',nextAction:'Ask production.'}]
}};
const promise = {id:'promise-8',direction:'mine',who:'Jules',what:'Prepare revised invoice',
  due:'2026-11-18',state:'open',made_at:now,sources:['m-8']};
const evaluation = {finding_key:'fx9',rule_id:'invalid_discount',customer_id:'cus_T',rule_version:'discount.v1',
  outcome:'finding',severity:'low',currency:'USD',expected_value:'1.10',actual_value:'1.20',difference:'0.10',
  impact_estimate:'0.10',evidence:{}};
const passage = {chunkId:'p1',sourceType:'email',text:'Please check our date.',score:0.81,occurredAt:now,
  breadcrumb:{externalId:'m6',permalink:'https://example.com/private'}};

test('Basebase memory and search retain source distinctions and no extra fields',()=>{
  const [m]=bridge('basebase',{memories:[{id:'m1',content:'We close at five.',category:'hours',updated_at:now,secret:'private'}]});
  assert.equal(m.observed_at, '2026-11-20T16:00:00.000Z');
  assert.equal(m.concern,false);
  assert.deepEqual(Object.keys(m).sort(),['concern','customer','detail','evidence','id','observed_at','owner','title']);
  const [d,a]=bridge('basebase',{deals:[{id:'1',name:'Work order',account_name:'Acorn',amount:0,close_date:'2026-01-09'}],
    accounts:[{id:'1',name:'Acorn'}]});
  assert.notEqual(d.id,a.id);
  assert.match(d.detail,/Amount 0/);
  assert.equal(d.observed_at,'');
  assert.equal(d.customer,a.customer);
});

test('Promise Ledger evidence and v1 backups keep commitments tied to sources and workspace',()=>{
  const [one]=bridge('promise_ledger',evidence);
  assert.equal(one.concern,true);
  assert.ok(one.evidence.includes(quote));
  assert.equal(one.owner,'');
  const [two]=bridge('promise_ledger',{version:1,exportedFrom:'Promise Ledger',workspaces:[
    {id:'empty',analysis:null},{id:'w1',analysis:evidence.analysis}]});
  assert.match(two.id,/w1/);
  assert.equal(two.customer,one.customer);
  assert.equal(bridge('promise_ledger',{...evidence,syntheticData:true})[0].concern,false);
  const altered=structuredClone(evidence);
  altered.analysis.commitments[0].intent='tentative';
  assert.equal(bridge('promise_ledger',altered)[0].concern,false);
  altered.analysis.sources[0].accountId='other';
  assert.throws(()=>bridge('promise_ledger',altered),/quotation/);
  altered.analysis.sources[0]={id:'S1',accountId:'byo',text:'Unrelated evidence.'};
  assert.throws(()=>bridge('promise_ledger',altered),/quotation/);
});

test('The Machine JSONL rows distinguish direction and state',()=>{
  assert.equal(bridge('the_machine',promise)[0].concern,true);
  const rows=bridge('the_machine',{promises:[{...promise,direction:'theirs'},{...promise,id:'promise-9',state:'done'}]});
  assert.equal(rows[0].owner,'Jules');
  assert.deepEqual(rows.map(r=>r.concern),[false,false]);
  assert.match(rows[1].evidence,/m-8/);
});

test('Etherlabs keeps decimals as strings and blocked cases as reviews',()=>{
  const list=bridge('etherlabs',['finding','blocked','grace','clear'].map(outcome=>({...evaluation,outcome,finding_key:outcome})));
  assert.deepEqual(list.map(r=>r.concern),[true,true,false,false]);
  assert.match(list[0].detail,/difference 0\.10/);
  assert.equal(list[0].observed_at,'');
  assert.throws(()=>bridge('etherlabs',{...evaluation,impact_estimate:0.1}),/decimal/);
});

test('ConnectAI accepts successful MCP search results, discards unneeded data and rejects errors',()=>{
  const result = {structuredContent:{passages:[passage]}};
  for (const payload of [{jsonrpc:'2.0',id:1,result},result,result.structuredContent]) {
    const [hit]=bridge('connectai',payload);
    assert.equal(hit.concern,false);
    assert.match(hit.evidence,/m6/);
    assert.doesNotMatch(JSON.stringify(hit),/https:/);
  }
  assert.throws(()=>bridge('connectai',{result:{...result,isError:true}}),/MCP/);
});

test('invalid source, missing fields, oversize batches and duplicates fail closed',()=>{
  for(const source of ['other','basebase','promise_ledger','the_machine','etherlabs','connectai'])
    assert.throws(()=>bridge(source,{}),/Invalid bridge/);
  assert.throws(()=>bridge('the_machine',[promise,promise]),/duplicate/);
  assert.throws(()=>bridge('basebase',{memories:Array(101).fill({})}),/rows/);
  assert.throws(()=>bridge('basebase',{memories:[{id:'1',content:'😅'.repeat(265000)}]}),/size/);
});

test('serialized n8n function runs without module access and only returns normalized plain data',()=>{
  const payload={memories:[{id:'1',content:'=1+1\n<script>noop</script>',metadata:{untrusted:'not included'}}]};
  const [r]=vm.runInNewContext('('+bridge.toString()+')("basebase",data)',{data:payload});
  assert.equal(r.detail,"'=1+1 ‹script›noop‹/script›");
  assert.equal(r.metadata,undefined);
});
