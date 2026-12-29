'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const watch=require('../workflows/08-Watch.json');
const {schema,values,samples}=require('../src/book.cjs');
const {audit}=require('../src/audit.cjs');
const raw=b=>({valueRanges:Object.entries(schema()).map(([tab,keys])=>({values:[keys,...values(tab,b[tab]||[])]}))});
function scan(){
  const at=new Date().toISOString(),book=samples(at);
  book.Imports=[];book.Evidence=[];book.Jobs.length=1;
  const job=book.Jobs[0];job.mode='live';
  const history={'Validate workbook':[{id:'fixture'}],'Read workbook':[raw(book)],
    'Check visit':[{id:job.event_id,status:'confirmed',attendees:[{email:job.customer_email}],start:{date:job.expected_date}}],
    'Check invoice':[{id:job.invoice_id,status:'draft',customer_email:job.customer_email,currency:'usd',
      lines:{has_more:false,data:[{id:job.fee_line_id,amount:15000}]},auto_advance:true,
      automatically_finalizes_at:Math.floor(Date.now()/1000)+900}],
    'Find sent record':[{}]};
  const scope=items=>({all:()=>items.map(json=>({json})),first:()=>({json:items[0]})});
  function run(label,items){
    const node=watch.nodes.find(n=>n.name===label);
    const fn=new Function('$input','$',node.parameters.jsCode);
    return (history[label]=fn(scope(items),key=>scope(history[key])).map(i=>i.json));
  }
  run('Select live jobs',history['Read workbook']);
  run('Match provider records',[{error:true}]);
  return {book,history,run};
}
test('Watch publishes observations and views together and previews internal notices only after the receipt',()=>{
  const {book,run}=scan();
  const state=run('Reconcile and audit',[raw(book)]);
  const [batch]=run('Prepare batch',state);
  assert.equal(batch.valueInputOption,'RAW');
  assert.deepEqual(batch.data.map(r=>r.range.split('!')[0]),['Evidence','Findings','Alerts','Memory','Health']);
  const receipt={spreadsheetId:'fixture',responses:Array(5).fill({}),totalUpdatedCells:128};
  const [r]=run('Review report',[receipt]);
  assert.equal(r.format,'3rd-eye/1');
  assert.equal(r.digest.send,false);
  assert.equal(r.briefing.send,false);
  assert.equal(r.briefing.items.length,2);
  assert.equal(r.briefing.items[0].id,'JOB-104:fee');
  assert.match(r.briefing.items[0].detail,/scheduled to finalize/);
  assert.match(r.briefing.items[0].draft,/JOB-104/);
  assert.equal(r.briefing.covered[0].id,'JOB-104:visit');
  assert.equal(r.digest.notices.length,3);
  assert.equal(r.cases[0].exposure,15000);
  assert.deepEqual(r.cases[0].findings.map(f=>f.status),['verified','mismatch','unknown','mismatch']);
  assert.ok(!JSON.stringify(r).includes('john@example.com'));
  for(const patch of [{responses:[]},{spreadsheetId:'other'},{totalUpdatedCells:0}])
    assert.throws(()=>run('Review report',[{...receipt,...patch}]),/Unconfirmed/);
});
test('Rechecking detects changed terms and competing writers before preparing a batch',()=>{
  for(const tab of ['Jobs','Evidence','Findings','Alerts','Memory','Health']){
    const {book,run}=scan();
    book[tab]=[];
    if(tab!=='Jobs'&&tab!=='Health')book[tab].push({[schema()[tab][0]]:'competing update'});
    assert.throws(()=>run('Reconcile and audit',[raw(book)]),/changed during collection/);
  }
});
test('A newly recorded review is taken from the second read',()=>{
  const {book,run}=scan();
  const first=run('Reconcile and audit',[raw(book)])[0];
  book.Findings=first.snapshot.cases[0].findings;
  book.Reviews=[{...first.alerts[0],decision:'acknowledge'}];
  const second=scan();
  second.history['Read workbook']=[raw({...book,Reviews:[]})];
  assert.equal(second.run('Reconcile and audit',[raw(book)])[0].alerts[0].review,'acknowledge');
});
test('Timer escalates inside 30 minutes and reopens at the deadline even after acknowledgement',()=>{
  const {book,history}=scan();
  const t=Date.now(),at=m=>new Date(t+m*60000).toISOString();
  const row=history['Match provider records'][0].rows[0];
  const snap=JSON.parse(row.snapshot_json);
  snap.autoFinalizeAt=Math.floor(t/1000)+2400;
  book.Evidence=[row];
  const review=m=>{
    snap.observedAt=row.observed_at=at(m);row.snapshot_json=JSON.stringify(snap);
    const r=audit(book,at(m));book.Findings=r.Findings;
    const timer=r.Alerts.find(a=>a.finding_id.endsWith(':finalization'));
    book.Reviews=[{...timer,decision:'acknowledge'}];return timer;
  };
  assert.equal(review(0).priority,'review');
  assert.equal(review(5).review,'acknowledge');
  assert.equal(review(11).review,'none');
  assert.equal(review(12).priority,'urgent');
  const due=review(40);assert.equal(due.review,'none');assert.match(due.issue,/unknown/);
  snap.fee.cents=0;assert.equal(review(41),undefined);
});
test('Scheduled Watch writes the same concise brief into Health E2 and the confirmed report',()=>{
  const {book,run}=scan();
  const state=run('Reconcile and audit',[raw(book)]);
  const [batch]=run('Prepare batch',state);
  const cell=batch.data.find(d=>d.range.startsWith('Health!')).values[0][4];
  const [r]=run('Review report',[{spreadsheetId:'fixture',responses:Array(5).fill({}),totalUpdatedCells:128}]);
  assert.equal(cell,r.brief);assert.match(cell,/1 job needs review/);
  assert.match(cell,/\$150 remains on the draft/);assert.equal(r.digest.send,false);
  assert.doesNotMatch(cell,/john@example|customer_email/);
});
