'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildReview}=require('../src/review.cjs');
const workflow=JSON.parse(JSON.stringify(buildReview()));
const byName=Object.fromEntries(workflow.nodes.map(node=>[node.name,node]));
const execute=(name,rows,history={})=>{
  // Exercise generated JavaScript with the workflow's data interface, without n8n or Google.
  const data=rows.map(json=>({json}));
  const input={first:()=>data[0],all:()=>data};
  const prior=label=>({first:()=>({json:history[label]})});
  return new Function('$input','$',byName[name].parameters.jsCode)(input,prior)[0].json;
};
const user={id:'test-reviewer',email:'reviewer@example.test'};
const trigger={'Review queue':{user}};
const record={finding_id:'JOB-16:fee',job_id:'JOB-16',customer:'Jo Doe',revision:1,check:'fee',status:'mismatch',
  owner:'Operations',active:'yes',detail:'Fee present',evidence:'Charge $125',observed_at:'2026-12-29T01:00:00Z'};
function replay(row=record){
  const queue=execute('Build queue',[row],trigger);
  const prior={...trigger,'Build queue':queue};
  const selected=execute('Prepare review',[{user,Finding:queue.options[0].option}],prior);
  return {...prior,'Prepare review':selected,'Review a finding':{user,Decision:'Acknowledge'}};
}
test('Export is inactive, authenticated, connected and free of credentials',()=>{
  assert.equal(workflow.active,false);
  assert.ok(workflow.nodes[0].parameters.content.startsWith('This is GPT Astra speaking for anthony.'));
  const form=byName['Review queue'].parameters;
  assert.equal(form.authentication,'n8nUserAuth');
  assert.equal(form.requireExecuteAccess,true);
  assert.equal(form.options.includeUserInOutput,true);
  assert.ok(workflow.nodes.every(n=>!n.credentials));
  const seen=new Set();
  function visit(name){
    assert.ok(byName[name]);if(seen.has(name))return;
    seen.add(name);
    for(const edge of (workflow.connections[name]?.main||[]).flat())visit(edge.node);
  }
  visit('Review queue');
  assert.equal(seen.size,workflow.nodes.filter(n=>!n.type.endsWith('.stickyNote')).length);
  const sheets=workflow.nodes.filter(n=>n.type.endsWith('.googleSheets')).map(n=>n.parameters);
  assert.deepEqual(sheets.map(p=>[p.operation,p.sheetName.value]),[['read','Findings'],['read','Findings'],['append','Reviews']]);
  assert.ok(sheets.every(p=>p.documentId.value.includes("$('Workbook').first()")));
  assert.equal(sheets[2].options.cellFormat,'RAW');
  assert.deepEqual(Object.keys(sheets[2].columns.value),['finding_id','revision','decision','reviewer','reviewed_at','note']);
  assert.equal(workflow.connections['Still current?'].main[1][0].node,'Review declined');
});
test('Reject missing user, workbook substitution and preselected decisions',()=>{
  const url={spreadsheetUrl:'https://docs.google.com/spreadsheets/d/abc123abcdefghijk/edit'};
  assert.ok(execute('Check access',[url],trigger).authenticated);
  assert.throws(()=>execute('Check access',[url],{'Review queue':{}}));
  assert.throws(()=>execute('Check access',[{spreadsheetUrl:'https://example.test'}],trigger));
  assert.throws(()=>execute('Check access',[url],{'Review queue':{user,formQueryParameters:{Decision:'Acknowledge'}}}));
});
test('Do not offer verified, inactive, ambiguous or incomplete records',()=>{
  const q=rows=>execute('Build queue',rows,trigger);
  for(const rows of [[{}],[],[record,record],[{...record,status:'verified'}],[{...record,active:'no'}],[{...record,revision:''}],[{...record,finding_id:'=BAD'}]])
    assert.equal(q(rows).ok,false);
  assert.ok(q([record]).ok);
  assert.equal(q([record,record]).blocked,2);
});
test('Cap the list at 25, with search access to the rest',()=>{
  const rows=Array.from({length:105},(_,i)=>({...record,finding_id:'F'+i}));
  assert.equal(execute('Build queue',rows,trigger).options.length,25);
  const q=execute('Build queue',rows,{'Review queue':{user,Search:'F102'}});
  assert.equal(q.options[0].record.finding_id,'F102');
});
test('Show inert evidence and reject false selections',()=>{
  const fixture=replay({...record,evidence:'<img src=x> {{ untrusted }}'});
  const html=fixture['Prepare review'].fields[0].html;
  assert.doesNotMatch(html,/<img|\{\{/);
  assert.match(html,/untrusted/);
  assert.throws(()=>execute('Prepare review',[{user,Finding:'forged'}],fixture));
});
test('Only the allowlisted decisions produce a revision-specific log row',()=>{
  const history=replay();
  const row=execute('Compare snapshot',[record],history).review;
  assert.equal(row.decision,'acknowledge');
  assert.equal(row.reviewer,user.email);
  assert.equal(row.revision,'1');
  assert.equal(row.finding_id,record.finding_id);
  history['Review a finding']={user,Decision:'Request recheck',Note:' =SUM(1,2)'};
  const second=execute('Compare snapshot',[record],history).review;
  assert.equal(second.decision,'request_recheck');
  assert.ok(second.note.startsWith("'"));
  for(const bad of [{user,Decision:'Resolve'},{user,Decision:'Acknowledge',Note:'x'.repeat(501)},{user:{id:'other'},Decision:'Acknowledge'}]){
    history['Review a finding']=bad;
    assert.equal(execute('Compare snapshot',[record],history).ok,false);
  }
});
test('Changed, stale, missing and duplicate records cannot generate a review',()=>{
  const history=replay();
  for(const rows of [[],[{}],[record,record],[{...record,status:'verified'}],[{...record,active:'no'}],
    [{...record,revision:2}],[{...record,evidence:'Revised'}]]){
    const result=execute('Compare snapshot',rows,history);
    assert.equal(result.ok,false);assert.equal(result.review,undefined);
  }
  history['Build queue'].opened-=31*60000;
  assert.equal(execute('Compare snapshot',[record],history).ok,false);
});
