'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {sampleReport}=require('../morning/sample.cjs');
const {morning}=require('../src/morning.cjs');
const first=sampleReport(0),at=first.at;
test('Morning brief ranks the timer ahead of unbilled work and groups it with the fee',()=>{
  const out=morning(first,at,'Anthony');
  assert.equal(out.headline,'Good morning, Anthony.');
  assert.equal(out.send,false);assert.equal(out.items.length,2);
  assert.match(out.items[0].title,/\$150/);assert.match(out.items[0].detail,/15 minutes/);
  assert.equal(out.items[0].rank,0);assert.match(out.items[0].proof,/il_104/);
  assert.match(out.items[1].title,/no linked invoice/);assert.equal(out.covered.length,2);
});
test('Draft messages never assert that an action completed and exclude personal mailboxes',()=>{
  const [bill,unbilled]=morning(first,at).items;
  assert.match(bill.draft,/JOB-104/);assert.match(bill.draft,/existing correction/);
  assert.match(unbilled.draft,/JOB-105/);assert.match(unbilled.draft,/duplicate/);
  assert.doesNotMatch(bill.draft+unbilled.draft,/@|was sent|I have applied/);
});
test('Correcting one issue leaves the second pending and does not offer a duplicate waiver',()=>{
  const one=morning(sampleReport(1),at);
  assert.equal(one.items.length,1);assert.equal(one.items[0].id,'JOB-105:unbilled');
  assert.ok(one.covered.find(x=>x.id==='JOB-104:fee').newly);
  assert.equal(one.quiet,false);
  const done=morning(sampleReport(2),at);
  assert.equal(done.items.length,0);assert.equal(done.quiet,true);
  assert.equal(done.covered.length,4);
});
test('A due time crossing cannot prompt an unverified draft hold',()=>{
  const late=morning(first,new Date(Date.parse(at)+16*60000).toISOString());
  assert.match(late.items[0].detail,/has passed/);
  assert.doesNotMatch(late.items[0].draft,/pause finalization/);
});
test('A pending job moves to review at 24 hours while the same report is open',()=>{
  const report=sampleReport(1),job=report.cases[1].findings[0];
  const time=minutes=>new Date(Date.parse(at)+minutes*60000).toISOString();
  Object.assign(job,{status:'pending',observed_at:time(-1435),detail:'Inside the billing window.',
    evidence:'Job record / completed '+time(-1435)});
  assert.equal(morning(report,time(4)).waiting[0].id,'JOB-105:unbilled');
  const review=morning(report,time(5));
  assert.equal(review.waiting.length,0);
  assert.match(review.items[0].detail,/at least 24 hours/);
  assert.match(review.items[0].draft,/existing/);
  job.evidence='';
  assert.equal(morning(report,time(6)).items[0].draft,'');
});
test('Pending provider checks still need fresh evidence',()=>{
  const report=sampleReport(2),visit=report.cases[0].findings[0];
  Object.assign(visit,{status:'pending',observed_at:new Date(Date.parse(at)-1800001).toISOString()});
  const result=morning(report,at);
  assert.equal(result.waiting.length,0);
  assert.equal(result.items[0].id,visit.finding_id);
  assert.equal(result.quiet,false);
});
test('Reports from the future or over 30 minutes old do not give an all-clear',()=>{
  for(const offset of [-1,1800001]){
    const out=morning(sampleReport(2),new Date(Date.parse(at)+offset).toISOString());
    assert.equal(out.quiet,false);assert.equal(out.covered.length,0);
    assert.equal(out.items[0].draft,'');
  }
});
test('Empty reports, missing rows and pending checks do not say all is covered',()=>{
  const r=sampleReport(2);r.cases[0].findings[0].status='pending';
  const p=morning(r,at);assert.equal(p.waiting.length,1);assert.equal(p.quiet,false);
  assert.equal(morning({...r,cases:[]},at).quiet,false);
  r.cases[0].findings=[];assert.match(morning(r,at).items[0].title,/No findings/);
});
test('Live reports exclude sample cases and duplicate IDs fail closed',()=>{
  const r=sampleReport(0);r.cases[0].mode='live';
  const out=morning(r,at);assert.equal(out.items.length,1);assert.equal(out.covered.length,1);
  assert.match(out.notes[0],/excluded/);
  r.cases.push(r.cases[0]);assert.throws(()=>morning(r,at),/duplicate/);
});
test('Provider checks cannot mask an offline workspace or missing source',()=>{
  const results=['appointment','sent','selfInbox','waiver','autoAdvance'].map(key=>({key,proofId:'test1',actual:1,expected:1,
    status:'verified',observedAt:at,expiresAt:new Date(Date.parse(at)+100000).toISOString()}));
  const r={at,decision:{results},workflows:[]};assert.equal(morning(r,at).quiet,false);
  assert.equal(morning(r,at).items[0].id,'history');
  r.workflows=[{id:'one',state:'success'}];assert.equal(morning(r,at).quiet,true);
  delete results[0].expiresAt;assert.equal(morning(r,at).quiet,false);
  results.pop();assert.equal(morning(r,at).items.length,2);
});
test('A missing source stays open even when other checks remain verified',()=>{
  const r=sampleReport(2);
  r.events.push({kind:'absent',id:'JOB-104:delivery',job:'JOB-104'});
  assert.match(morning(r,at).items[0].title,/no longer listed/);
  const f=r.cases[0].findings[0];f.observed_at='2020-06-10T11:04:00Z';
  assert.equal(morning(r,at).items.length,2);
});
test('An earlier successful workflow version is not credited to the current version',()=>{
  const r={at,workflows:[{id:'wf',name:'Intake',state:'older version',last:{id:9}}],decision:{results:[]}};
  const out=morning(r,at);
  assert.equal(out.quiet,false);assert.equal(out.items.length,6);
  assert.match(out.items.find(i=>i.id==='wf').draft,/fictional records/);
});
