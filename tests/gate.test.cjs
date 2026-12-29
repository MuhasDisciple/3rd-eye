'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {evaluate,scenario}=require('../src/gate.cjs');
const {read}=require('../scripts/connect.cjs');
const {connect}=require('../src/connect.cjs');
const now='2026-06-11T13:00:00.000Z';
function clean(){
  const input=scenario(now);
  input.observations=input.checks.map(({key,source,record,expected})=>({
    key,source,record,actual:expected,caseId:input.caseId,revision:input.revision,
    ok:true,observedAt:now,proofId:'read-'+key
  }));
  return input;
}
test('Only an entirely verified set clears. The first expiration bounds the decision.',()=>{
  const one=evaluate(scenario(now),now);
  assert.deepEqual(one.results.map(r=>r.status),['verified','mismatch','unknown','mismatch']);
  assert.equal(one.route,'review');assert.equal(one.validUntil,null);
  const output=evaluate(clean(),now);
  assert.equal(output.route,'clear');
  assert.equal(output.validUntil,'2026-06-11T13:02:00.000Z');
  assert.equal(evaluate(clean(),'2026-06-11T13:02:00.001Z').route,'review');
});
for(const [name,patch] of Object.entries({
  'wrong customer':{caseId:'other'},'wrong record':{record:'another'},'old revision':{revision:'1'},
  'untrusted source':{source:'Other'},'future':{observedAt:'2026-06-11T13:00:01Z'},
  'impossible date':{observedAt:'2026-02-31T13:00:00Z'},'error envelope':{error:'failed'},
  'missing proof':{proofId:''},'string zero':{actual:'0'},'bad flag':{ok:'true'}
})){
  test('Inconclusive evidence stays local to one check • '+name,()=>{
    const input=clean();Object.assign(input.observations[1],patch);
    const r=evaluate(input,now);
    assert.equal(r.route,'review');
    assert.deepEqual(r.results.map(x=>x.status),['verified','unknown','verified','verified']);
  });
}
test('Duplicate evidence, duplicate rules and stray fields cannot silently produce a clear route',()=>{
  const c=clean();c.observations.push(c.observations[0]);
  assert.equal(evaluate(c,now).route,'review');
  c.observations.push({key:'other'});assert.throws(()=>evaluate(c,now),/Unexpected/);
  c.checks.push(c.checks[0]);assert.throws(()=>evaluate(c,now),/duplicate/);
  assert.throws(()=>evaluate({...c,checks:[]},now));
});
test('Embedded trial calls a matching copy of the gate and preserves paired item indexes',()=>{
  const all=read(),gate=all['09-Gate.json'];
  const nodes=all['10-Trial.json'].nodes.filter(n=>n.type.endsWith('.executeWorkflow'));
  assert.equal(nodes.length,3);
  for(const n of nodes)assert.deepEqual(JSON.parse(n.parameters.workflowJson),gate);
  const fn=new Function('$input',gate.nodes.find(n=>n.name==='Decide route').parameters.jsCode);
  const batch=[scenario(now),clean()];
  for(const item of batch)for(const o of item.observations)o.observedAt=new Date().toISOString();
  const result=fn({all:()=>batch.map(json=>({json}))});
  assert.deepEqual(result.map(r=>[r.json.route,r.pairedItem.item]),[['review',0],['clear',1]]);
});
test('Installer configures all seven workbook consumers without copying query parameters or enabling sends',()=>{
  const templates=read(),url='https://docs.google.com/spreadsheets/d/01234567890123456789';
  const out=connect(templates,url+'/edit?token=private');
  const fields=Object.values(out).flatMap(w=>w.nodes.flatMap(n=>n.parameters.assignments?.assignments||[]));
  assert.deepEqual(fields.filter(f=>f.name==='spreadsheetUrl').map(f=>f.value),Array(7).fill(url));
  assert.ok(fields.filter(f=>f.name.startsWith('enable')).every(f=>f.value===false));
  assert.ok(!JSON.stringify(templates).includes(url));
  assert.throws(()=>connect(templates,url.replace('google.com','google.com.example.com')));
});
