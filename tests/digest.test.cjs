'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildDigest}=require('../src/digest.cjs');
const wf=JSON.parse(JSON.stringify(buildDigest()));
const nodes=Object.fromEntries(wf.nodes.map(n=>[n.name,n]));
const now=Date.parse('2026-12-29T15:15:00.000Z');
const iso=(ago=0)=>new Date(now-ago*60000).toISOString();
function execute(name,rows,history={}){
  const wrap=records=>({first:()=>({json:records[0]}),all:()=>records.map(json=>({json}))});
  const FixedDate=class extends Date{static now(){return now;}};
  return new Function('$input','$','Date',nodes[name].parameters.jsCode)(wrap(rows),key=>wrap(history[key]),FixedDate).map(i=>i.json);
}
const settings={spreadsheetUrl:'https://docs.google.com/spreadsheets/d/abcd123456789abcdefghijk/edit',operatorEmail:'ops+kept@example.test',enableSending:true};
const row={finding_id:'JOB-104:fee',revision:'r1',job_id:'JOB-104',priority:'urgent',
  owner:'Accounts',issue:'Fee still present',next_step:'Check the updated invoice',observed_at:iso(5),review:'none',mode:'live'};
function digest(rows=[row],notices=[],opts={}){
  const checked=execute('Validate settings',[{...settings,...opts}]);
  return execute('Prepare digest',rows,{'Read notices':notices,'Validate settings':checked})[0];
}
const receipt=(responses,batch=digest())=>execute('Require Gmail receipt',responses,{'Prepare digest':[batch]});
test('Inactive export has two triggers and no credentials, address or opt-in by default',()=>{
  assert.equal(wf.active,false);
  assert.ok(wf.nodes[0].parameters.content.startsWith('This is GPT Astra speaking for anthony.'));
  assert.equal(wf.nodes.filter(n=>n.type.endsWith('Trigger')).length,2);
  assert.ok(wf.nodes.every(n=>!n.credentials));
  const cfg=Object.fromEntries(nodes['Digest settings'].parameters.assignments.assignments.map(a=>[a.name,a.value]));
  assert.equal(cfg.operatorEmail,'');
  assert.equal(cfg.enableSending,false);
  const schedule=wf.nodes.find(n=>n.type.endsWith('scheduleTrigger'));
  assert.deepEqual(schedule.parameters.rule.interval,[{field:'minutes',minutesInterval:15}]);
  const sheets=wf.nodes.filter(n=>n.type.endsWith('googleSheets'));
  assert.deepEqual(sheets.map(n=>[n.parameters.operation,n.parameters.sheetName.value]),[['read','Notices'],['read','Alerts'],['append','Notices']]);
  assert.equal(nodes['Append notices'].parameters.options.cellFormat,'RAW');
});
test('Preview terminates before Gmail, even with real findings',()=>{
  for(const enableSending of [false,'true',1,null,undefined]){
    const batch=digest([row],[],{operatorEmail:'',enableSending});
    assert.equal(batch.send,false);assert.match(batch.body,/Fee still present/);
    assert.throws(()=>receipt([{id:'msg'}],batch));
  }
  const gate=nodes['Send enabled and ready?'];
  assert.equal(gate.parameters.conditions.conditions[0].leftValue,'={{ $json.send }}');
  const [yes,no]=wf.connections[gate.name].main;
  assert.equal(yes[0].node,'Send internal digest');
  assert.equal(nodes[no[0].node].type,'n8n-nodes-base.noOp');
  assert.equal(wf.connections[no[0].node],undefined);
});
test('Only one configured mailbox can receive plain text',()=>{
  const gmail=nodes['Send internal digest'];
  assert.equal(gmail.parameters.sendTo,"={{ $('Digest settings').first().json.operatorEmail }}");
  assert.equal(gmail.parameters.emailType,'text');
  assert.equal(gmail.parameters.options.ccList,undefined);
  assert.equal(gmail.parameters.options.bccList,undefined);
  assert.equal(gmail.retryOnFail,false);
  for(const operatorEmail of ['','user@example.test,admin@other.test','a@b.com\n','a@b.com\r\nBcc: manager@c.com','A <a@b.com>',42])
    assert.throws(()=>digest([row],[],{operatorEmail}));
  assert.throws(()=>digest([row],[],{spreadsheetUrl:'https://example.test'}));
  assert.equal(digest([{...row,operatorEmail:'elsewhere@test.com'}]).send,true);
});
test('Exclude sample, acknowledged, missing, conflicting and future records',()=>{
  for(const rows of [[],[{}],[{...row,mode:'sample'}],[{...row,mode:undefined}],[{...row,review:'acknowledge'}],
    [{...row,review:''}],[{...row,revision:''}],[{...row,observed_at:iso(-1)}],[{...row,observed_at:'not a date'}],
    [row,{...row,revision:2}],[row,{...row,review:'acknowledge'}]]){
    const batch=digest(rows);assert.equal(batch.send,false);assert.equal(batch.body,'');
  }
  assert.equal(digest([row,row]).notices.length,1);
  assert.match(digest([{...row,review:'request_recheck'}]).body,/RECHECK REQUESTED/);
});
test('Stale feed is distinguishable from a clear queue and mixed stale rows are withheld',()=>{
  const stale={...row,finding_id:'old',observed_at:iso(31),issue:'OBSOLETE'};
  assert.ok(digest([{...row,observed_at:iso(30)}]).send);
  const old=digest([stale]);
  assert.equal(old.send,false);assert.match(old.reason,/Stale feed/);
  const mixed=digest([row,stale]);
  assert.equal(mixed.stats.stale,1);assert.doesNotMatch(mixed.body,/OBSOLETE/);
});
test('One digest of at most 20, urgent first, only selected revisions logged',()=>{
  const records=Array.from({length:24},(_,i)=>({...row,priority:'review',finding_id:'id-'+i}));
  const batch=digest([...records,row]);
  assert.equal(batch.notices.length,20);assert.equal(batch.stats.deferred,5);
  assert.equal(batch.notices[0].finding_id,row.finding_id);
  const logged=receipt([{id:'gmail-01'}],batch);
  assert.equal(logged.length,20);
  assert.ok(logged.every(r=>r.message_id==='gmail-01'&&Number.isFinite(Date.parse(r.notified_at))));
  assert.equal(digest([...records,row],logged).notices.length,5);
});
test('Require one confirmed Gmail ID. Suppress repeated IDs and revisions, even after recheck requests',()=>{
  for(const result of [[],[{}],[{threadId:'thread'}],[{error:'failed',id:'m1'}],[{id:'m1'},{id:'m2'}]])
    assert.throws(()=>receipt(result));
  const log=receipt([{id:'a1b2c3'}]);
  assert.deepEqual(Object.keys(log[0]),['finding_id','revision','notified_at','message_id']);
  assert.equal(digest([row],log).send,false);
  assert.equal(digest([{...row,review:'request_recheck',observed_at:iso(1)}],log).send,false);
  assert.equal(digest([{...row,revision:'r2'}],log).send,true);
  assert.throws(()=>digest([row],[{...log[0],message_id:''}]));
});
