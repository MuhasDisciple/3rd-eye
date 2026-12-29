'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {briefing}=require('../src/brief.cjs');
const {example}=require('../src/core.cjs');
const {samples,binding}=require('../src/book.cjs');
const {audit}=require('../src/audit.cjs');
const {report}=require('../src/hub.cjs');
const {now,snapshot}=example();
function fixture(){
  const book=samples(now),job=book.Jobs[0];
  book.Imports=[];job.mode='live';
  const source={...snapshot,delivery:null,stage:'draft',autoFinalizeAt:Date.parse(now)/1000+900};
  function read(m=0){
    const at=new Date(Date.parse(now)+60000*m).toISOString();
    const obs={...source,observedAt:at};
    book.Evidence=[{job_id:job.job_id,terms_revision:'1',observed_at:at,binding:binding(job),snapshot_json:JSON.stringify(obs)}];
    const results=audit(book,at),r=report(book,results,at);
    book.Findings=results.Findings;
    return r;
  }
  return {book,job,source,read};
}
test('One job leads with the actual fee and timer. Samples are excluded from a live brief.',()=>{
  const {read,source}=fixture();
  source.fee={...source.fee,cents:4012};
  const b=briefing(read());
  assert.equal(b.attention.length,1);assert.equal(b.omitted,1);
  const r=b.attention[0];
  assert.equal(r.open,3);assert.equal(r.minutes,15);assert.equal(b.unknown,1);
  assert.match(r.title,/\$40\.12/);assert.match(r.reason,/15 minutes/);
  assert.match(r.note,/3rd Eye has not placed a hold/);
  assert.doesNotMatch(b.text,/JOB-105|150|@example/);
});
test('A waiver recheck retires the timer without claiming an email was delivered',()=>{
  const {read,source}=fixture();read();
  source.fee={...source.fee,cents:0,proof:'Updated fee'};
  const b=briefing(read(1));
  assert.equal(b.removed,1);assert.equal(b.attention[0].open,1);
  assert.match(b.attention[0].title,/Dispatch of the revised invoice remains unverified/);
  assert.deepEqual(b.confirmed.filter(f=>f.changed).map(f=>f.check),['fee']);
  assert.match(b.text,/Newly verified/);
  source.delivery={id:'in_104',sentAt:now,proof:'Sent folder'};
  const c=briefing(read(2));
  assert.equal(c.attention.length,0);assert.equal(c.confirmed.length,3);
  assert.match(c.confirmed[0].detail,/Receipt is unconfirmed/);
  assert.equal(briefing(read(3)).confirmed.some(f=>f.changed),false);
});
test('An elapsed billing deadline does not prove the draft finalized',()=>{
  const b=briefing(fixture().read(15));
  assert.equal(b.unknown,2);assert.match(b.attention[0].title,/status now/);
  assert.doesNotMatch(b.attention[0].next,/hold/);
});
test('Pending work and an empty scan cannot produce an all-clear',()=>{
  const book=samples(now);
  book.Jobs.shift();book.Imports=[];
  book.Jobs[0].billable_completed_at=now;
  const b=briefing(report(book,audit(book,now),now));
  assert.equal(b.attention.length,0);assert.equal(b.watching.length,1);
  assert.match(b.summary,/pending/);assert.match(briefing({cases:[],at:now}).summary,/No jobs/);
});
test('Acknowledged work stays open. The first three entries in the workbook favor urgent deadlines.',()=>{
  const r=fixture().read();
  const jobs=[22,7,11,8].map((m,i)=>{
    const c=structuredClone(r.cases[0]);
    c.id='ID-'+i;
    for(const f of c.findings){
      f.finding_id=c.id+':'+f.check;f.review='acknowledge';
      if(f.check==='finalization')f.detail='Scheduled '+new Date(Date.parse(now)+60000*m).toISOString()+'.';
    }
    return c;
  });
  const b=briefing({cases:jobs,at:now});
  assert.deepEqual(b.attention.map(r=>r.minutes),[7,8,11,22]);
  assert.ok(b.attention.every(r=>r.ack));assert.match(b.text,/1 more job/);assert.doesNotMatch(b.text,/ID-0/);
});
test('Repeated job and check IDs are rejected before presenting a brief',()=>{
  const r=fixture().read(),c=r.cases[0];
  assert.throws(()=>briefing({...r,cases:[c,c]}),/Duplicate job/);
  c.findings.push(c.findings[0]);assert.throws(()=>briefing(r),/Duplicate check/);
});
