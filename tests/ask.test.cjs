'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {buildAsk} = require('../src/ask.cjs');
const workflow = JSON.parse(JSON.stringify(buildAsk()));
const get = name => workflow.nodes.find(n => n.name === name);
const now = Date.now();
const time = age => new Date(now - age * 60000).toISOString();
const form = {job_id:'JOB-104',question:'What is still open?',user:{id:'reader'}};
const finding = {job_id:'JOB-104',finding_id:'X1',check:'Fee',status:'mismatch',detail:'$150 remains.',
  evidence:'invoice 4',observed_at:time(0),owner:'Operator',active:'yes'};
const memory = {job_id:'JOB-104',memory_id:'M1',title:'Promise',source:'Gmail',detail:'Waive the installation fee.',
  evidence:'source 1',observed_at:time(1),active:'yes'};
function run(name, rows, prior = {}) {
  const wrap = list => ({first:()=>({json:list[0]}),all:()=>list.map(json=>({json}))});
  const fn = new Function('$input','$',get(name).parameters.jsCode);
  return fn(wrap(rows), node => {
    assert.ok(prior[node], 'Unexpected reference to ' + node);
    return wrap(prior[node]);
  })[0].json;
}
const search = (f=form, findings=[finding], notes=[memory]) =>
  run('Search this job',notes,{'Ask 3rd Eye':[f], 'Read findings':findings});
const rank = (ctx,resp) => run('Rank candidates',[resp],{'Search this job':[ctx]});
const show = (ctx,batch,resp) => run('Cite workbook evidence',[resp],
  {'Search this job':[ctx], 'Rank candidates':batch && [batch]});
const response = ids => ({choices:[{finish_reason:'stop',message:{content:JSON.stringify({ids})}}]});
const consent = {...form,use_ai:'YES'};

test('inactive, restricted, read-only, and optional API nodes disabled',()=>{
  assert.equal(workflow.active,false);
  assert.equal(workflow.nodes[0].parameters.content.split('\n')[0],'This is GPT Astra speaking for anthony.');
  assert.equal(get('Ask 3rd Eye').parameters.authentication,'n8nUserAuth');
  assert.equal(get('Ask 3rd Eye').parameters.requireExecuteAccess,true);
  assert.equal(get('Ask 3rd Eye').parameters.options.includeUserInOutput,true);
  const readers = workflow.nodes.filter(n=>n.type.endsWith('.googleSheets'));
  assert.equal(readers.length,2);
  for (const n of readers) {
    assert.equal(n.parameters.operation,'read');
    assert.equal(n.parameters.filtersUI.values[0].lookupColumn,'job_id');
    assert.equal(n.executeOnce,true);
    assert.equal(n.alwaysOutputData,true);
  }
  for (const n of workflow.nodes.filter(n=>n.type.endsWith('.httpRequest'))) {
    assert.equal(n.disabled,true);
    assert.equal(n.parameters.nodeCredentialType,'openAiApi');
    assert.match(n.parameters.url,/^https:\/\/api\.openai\.com\/v1\//);
  }
  assert.equal(workflow.connections['AI requested?'].main[1][0].node,'Cite workbook evidence');
  for (const edges of Object.values(workflow.connections))
    for (const link of edges.main.flat()) assert.ok(get(link.node));
});
test('preflight rejects missing identity, invalid workbook and empty job ID',()=>{
  const url = 'https://docs.google.com/spreadsheets/d/id123/edit#gid=0';
  const check = (f,spreadsheetUrl=url)=>run('Check access',[{spreadsheetUrl}],{'Ask 3rd Eye':[f]});
  assert.deepEqual(check(form),{job_id:form.job_id});
  assert.throws(()=>check({...form,user:null}));
  assert.throws(()=>check({...form,job_id:''}));
  assert.throws(()=>check(form,'https://example.test/'));
});
test('exact job equality, active yes only, include verified and pending checks',()=>{
  const ctx = search(form,[finding, ...['verified','pending','overdue','unknown'].map(status =>
    ({...finding,status,finding_id:status})), {...finding,job_id:'JOB-1040',detail:'private'},
    {...finding,job_id:'job-104',detail:'private'}],[memory,{...memory,active:'no',detail:'private'}]);
  assert.equal(ctx.rows.length,6);
  assert.doesNotMatch(JSON.stringify(ctx),/private/);
  assert.match(ctx.summary,/1 verified/);
  assert.match(ctx.summary,/1 pending/);
  assert.equal(ctx.ai,false);
  assert.equal(ctx.embed,undefined);
  assert.ok(show(ctx).references.includes('Finding/X1'));
  assert.equal(search({...consent,use_ai:'yes'}).ai,false);
  assert.equal(search({...consent,question:' '}).ai,false);
  assert.equal(search(consent,[{}],[{}]).ai,false);
});
test('stale and ambiguous evidence is never transmitted to an AI service',()=>{
  const ctx = search(consent,[{...finding,observed_at:time(31)},
    {...finding,finding_id:'repeat'}, {...finding,finding_id:'repeat'}],
    [{...memory,observed_at:'invalid'}]);
  assert.equal(ctx.ai,false);
  assert.match(show(ctx).html,/30 minutes/);
  assert.match(show(ctx).html,/REFRESH REQUIRED/);
  assert.doesNotMatch(ctx.summary,/mismatch/);
  const mixed = search(consent,[finding],[{...memory,observed_at:time(-5)}]);
  assert.equal(mixed.embed.input.length,2);
  assert.doesNotMatch(JSON.stringify(mixed.embed),/Waive/);
});
test('opted-in semantic ranking uses returned indices and constrained IDs',()=>{
  const ctx = search(consent,[finding,{...finding,job_id:'other',detail:'private'}],[memory]);
  const vector = n=>Array.from({length:256},(_,i)=>i===n ? 1 : 0);
  const batch = rank(ctx,{data:[{index:2,embedding:vector(0)},{index:1,embedding:vector(1)},{index:0,embedding:vector(0)}]});
  assert.equal(batch.semantic,true);
  assert.equal(batch.ids[0],'Memory/M1');
  assert.doesNotMatch(JSON.stringify([batch,ctx.embed]),/private|invoice 4|Operator/);
  assert.deepEqual(batch.chat.response_format.json_schema.schema.properties.ids.items.enum,batch.ids);
  assert.deepEqual(show(ctx,batch,response(['Memory/M1'])).references,['Memory/M1']);
  assert.match(show(ctx,batch,response(['Finding/X1'])).html,/&#36;150 remains/);
  assert.equal(rank(ctx,{error:'timeout'}).semantic,false);
});
test('invalid output falls back, injected markup never reaches HTML, API payload is bounded',()=>{
  const rows = Array.from({length:50},(_,i)=>({...finding,finding_id:'f'+i,detail:'<img src=x> Waive this.'}));
  const ctx = search(consent,rows,[memory]);
  const batch = rank(ctx,{});
  assert.equal(ctx.embed.input.length,17);
  assert.equal(batch.ids.length,8);
  const reply = show(ctx,batch,response(['bogus','<script>']));
  assert.doesNotMatch(reply.html,/<img|bogus|<script>/);
  assert.match(reply.html,/&#60;img/);
  assert.equal(reply.mode,'Workbook search');
  assert.equal(show(ctx,batch,{error:'Unavailable'}).mode,'Workbook search');
  assert.equal(show(ctx,batch,response([])).references.length,0);
});
