'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {samples} = require('../src/book.cjs');
const {requests, collect} = require('../src/sync.cjs');
const {audit} = require('../src/audit.cjs');

// Frozen UTC clock, fictional records, no adapters with network access.
const start = Date.parse('2026-06-10T20:45:00Z');
const at = minutes => new Date(start + minutes * 60000).toISOString();
function fixture() {
  // 'live' selects the stricter evidence checks. Every provider response is simulated here.
  const job = {...samples(at(0)).Jobs[0], mode:'live'};
  return {Jobs:[job], Imports:[], Evidence:[], Findings:[], Reviews:[]};
}
function scan(book, minute, {fee=0, draft=false, advance=false, wrongTo=false, partial=false, visit=true}={}) {
  const j = book.Jobs[0];
  const event = {id:j.event_id, status:'confirmed', attendees:[{email:j.customer_email}],
    start:{date:visit ? j.expected_date : '2026-06-13'}};
  const bill = {id:j.invoice_id, status:draft?'draft':'open', customer_email:j.customer_email, currency:'usd',
    auto_advance:advance, automatically_finalizes_at:draft ? Date.parse(at(15))/1000 : null,
    lines:{has_more:partial, data:[{id:j.fee_line_id,amount:fee}]}};
  const email = {id:'sent8', labelIds:['SENT'], internalDate:String(start-60000),
    payload:{headers:[{name:'Subject',value:j.invoice_id+' '+j.revision_token},
      {name:'To',value:wrongTo ? '"'+j.customer_email+'" <wrong@example.test>' : j.customer_email}]}};
  const rows = json => [{json}];
  book.Evidence = collect(requests(book),rows(event),rows(bill),rows({messages:[{id:email.id}]}),rows(email),at(minute));
  const result = audit(book,at(minute));
  book.Findings = result.Findings;
  return result;
}
function check(result, visit, fee, delivery) {
  const expected = {visit,fee,delivery};
  assert.deepEqual(Object.fromEntries(result.Findings.filter(f=>f.check!=='finalization').map(f=>[f.check,f.status])),expected);
  const ids = result.Findings.filter(f=>expected[f.check]!=='verified').map(f=>f.finding_id);
  assert.deepEqual(result.Alerts.map(a=>a.finding_id).sort(),ids.sort());
}
const hazard = {fee:15000,draft:true,advance:true,wrongTo:true};

test('A. Warn 15 minutes before automatic draft finalization without claiming a hold',()=>{
  const result = scan(fixture(),0,hazard);
  check(result,'verified','mismatch','unknown');
  const bill = result.Alerts.find(a=>a.finding_id.endsWith(':fee'));
  assert.equal(bill.priority,'urgent');
  assert.ok(bill.issue.includes(at(15)));
  const timer = result.Alerts.find(a=>a.finding_id.endsWith(':finalization'));
  assert.equal(timer.priority,'urgent');
  assert.match(timer.issue,/within 30 minutes/);
  assert.match(bill.issue,/\$150\.00/);
  assert.match(bill.next_step,/No hold has been applied/);
});

test('B. A repeat scan refreshes observation times without creating new alert revisions',()=>{
  const book=fixture(), first=scan(book,0,hazard), repeat=scan(book,5,hazard);
  const keys = result=>result.Alerts.map(r=>[r.finding_id,r.revision]);
  check(repeat,'verified','mismatch','unknown');
  assert.deepEqual(keys(repeat),keys(first));
  assert.ok(repeat.Alerts.every(r=>r.observed_at===at(5)));
});

test('C. A corrected fee clears only billing while the wrong recipient still needs review',()=>{
  const book=fixture();
  scan(book,0,hazard);
  const corrected=scan(book,10,{wrongTo:true});
  check(corrected,'verified','verified','unknown');
  assert.equal(corrected.Alerts[0].priority,'urgent');
  assert.doesNotMatch(corrected.Alerts[0].issue,/Billing is unresolved/);
});

test('D. Clean customer, date, fee and sent evidence produce no alert',()=>{
  const result=scan(fixture(),0);
  check(result,'verified','verified','verified');
  assert.match(result.Findings.find(f=>f.check==='delivery').detail,/Receipt is unconfirmed/);
});

test('E. A partial invoice cannot establish a waiver, even with a zero line',()=>{
  check(scan(fixture(),0,{partial:true}),'verified','unknown','verified');
});

test('F. An incorrect calendar date and a disabled automatic deadline remain distinct',()=>{
  const result=scan(fixture(),0,{visit:false,fee:15000,draft:true,advance:false});
  check(result,'mismatch','mismatch','verified');
  assert.ok(result.Alerts.every(a=>!a.issue.includes('Scheduled finalization')));
});

test('G. Expired evidence cannot preserve a clean bill of health',()=>{
  const book=fixture();
  scan(book,0);
  check(audit(book,at(31)),'unknown','unknown','unknown');
});
