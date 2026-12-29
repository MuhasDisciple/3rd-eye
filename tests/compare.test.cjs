'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compare}=require('../src/compare.cjs');
const {audit}=require('../src/audit.cjs');
const {samples}=require('../src/book.cjs');
const time='2026-06-11T13:00:00Z';
const fee=audit(samples(time),time).Findings.find(f=>f.check==='fee');
const clear={...fee,status:'verified',revision:'r2',observed_at:'2026-06-11T13:02:00Z',evidence:'Terms 1 / sample / zero fee'};
test('The next scan reports newly verified terms and keeps the before and after evidence',()=>{
  const [event]=compare([fee],[clear]);
  assert.equal(event.kind,'verified');assert.equal(event.before,fee.evidence);assert.equal(event.after,clear.evidence);
  assert.equal(compare([clear],[{...clear,observed_at:'2026-06-11T13:04:00Z'}]).length,0);
});
test('No inferred correction when terms change, a row disappears or observation times do not advance',()=>{
  assert.equal(compare([fee],[])[0].kind,'absent');
  assert.equal(compare([fee],[{...clear,evidence:'Terms 2 / sample / reset'}])[0].kind,'replaced');
  assert.equal(compare([fee],[{...clear,observed_at:fee.observed_at}])[0].kind,'updated');
  assert.equal(compare([fee],[{...clear,customer:'Somebody else'}])[0].kind,'replaced');
  assert.throws(()=>compare([fee,fee],[clear]),/Ambiguous/);
});
test('A fresh contradiction reopens a check. Evidence loss is reported separately.',()=>{
  assert.equal(compare([clear],[{...fee,observed_at:'2026-06-11T13:04:00Z'}])[0].kind,'reopened');
  assert.equal(compare([clear],[{...clear,status:'unknown'}])[0].kind,'uncertain');
  assert.equal(compare([],[clear])[0].kind,'added');
});
