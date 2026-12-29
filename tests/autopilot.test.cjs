'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorize,deadline,planScan,ledger,prepareMail,records,scheduleBrief,checkWrite}=require('../src/autopilot.cjs');
const workflow=require('../workflows/12-Autopilot.json');
const node=name=>workflow.nodes.find(n=>n.name===name);
const zone='America/New_York',now=Date.parse('2026-12-29T13:05:00Z');
const id='fictionalWorkbook104';
const settings={enableAI:true,spreadsheetUrl:'https://docs.google.com/spreadsheets/d/'+id,
  scope:'ThirdEyeAI',timeZone:zone,morningHour:8,enableSending:true,operatorEmail:'internal@example.com'};
const cfg=authorize(settings)[0].json;
const raw={range:'Autopilot!A1:L1000'};
const first='I will send the revised quote by today at 10 am.';
const second='We will call tomorrow at 4 pm.';
const text=first+' '+second;
const promise={quote:first,action:'Send the revised quote',deadline:'today at 10 am'};
const two=[promise,{quote:second,action:'Call',deadline:'tomorrow at 4 pm'}];
const part=s=>({mimeType:'text/plain',body:{data:Buffer.from(s).toString('base64url')}});
const message=(key='m1',s=text)=>({id:key,labelIds:['SENT','Label_1'],internalDate:String(now-300000),payload:part(s)});
const ai=promises=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({promises})}}]});
const plan={ids:['m1'],labelId:'Label_1'};
const collect=(promises=two,m=message())=>records(prepareMail([m],plan,now),[{id:m.id,response:ai(promises)}],zone);
const next=r=>({...raw,values:structuredClone(r.batch.data[0].values)});
const empty={ids:[]};
const timer=(r,at)=>scheduleBrief(next(r),next(r),cfg,empty,[],at);
const ready=()=>scheduleBrief(raw,raw,cfg,plan,collect(),now);
function receipt(output){
  const responses=output.batch.data.map(d=>({updatedCells:d.values.flat().length}));
  return {spreadsheetId:id,responses,totalUpdatedCells:responses.reduce((n,r)=>n+r.updatedCells,0)};
}

test('The exported flow requires opt-in, schedules 15 minute scans and can only address a fixed operator',()=>{
  const defaults=Object.fromEntries(node('Settings').parameters.assignments.assignments.map(a=>[a.name,a.value]));
  assert.deepEqual(authorize(defaults),[]);assert.equal(defaults.enableSending,false);
  assert.equal(node('Every 15 minutes').parameters.rule.interval[0].minutesInterval,15);
  assert.equal(node('Notify operator').parameters.sendTo,"={{ $('Settings').first().json.operatorEmail }}");
  assert.equal(node('Notify operator').retryOnFail,false);
  assert.equal(node('Notify operator').parameters.emailType,'text');
  for(const email of ['x@y.com,z@y.com','a@b.com\ncc: other@example.org','a..b@example.com','',[]])
    assert.throws(()=>authorize({...settings,operatorEmail:email}));
  assert.throws(()=>authorize({...settings,scope:'in:all'}));
  assert.throws(()=>authorize({...settings,spreadsheetUrl:'https://example.com'}));
  assert.equal(authorize({...settings,scope:'ALL_SENT'})[0].json.scope,'ALL_SENT');
  assert.ok(node('Publish ledger').parameters.url.endsWith("/values:batchUpdate' }}"));
});
test('No manual job. Two actions from one email are tracked independently. Replays skip the message.',()=>{
  const result=ready(),{rows}=ledger(next(result),cfg);
  assert.equal(rows.length,2);assert.equal(result.morning,true);assert.equal(result.notify,true);
  assert.deepEqual(rows.map(r=>r[0]),['m1.1','m1.2']);
  assert.deepEqual(rows.map(r=>r[3]),['2026-12-29T15:00:00.000Z','2026-12-30T21:00:00.000Z']);
  assert.equal(rows[0][5],first);assert.match(rows[0][7],/#sent\/m1$/);
  assert.deepEqual(planScan(next(result),cfg,{messages:[{id:'m1'}]},'Label_1').ids,[]);
  assert.equal(result.batch.valueInputOption,'RAW');
  assert.equal(result.batch.data[0].values[0][3],result.brief);
});
test('Quiet scans advance deadlines. Repeated alerts and duplicate morning sends stay suppressed.',()=>{
  const start=ready(),again=timer(start,now+900000);
  assert.equal(again.notify,false);assert.equal(again.morning,false);
  const passed=timer(again,now+7200000);
  assert.match(passed.brief,/Past due · unverified/);assert.equal(passed.notify,true);
  assert.equal(timer(passed,now+8000000).notify,false);
  const tomorrow=timer(passed,now+86400000);
  assert.equal(tomorrow.morning,true);assert.equal(tomorrow.notify,true);
  assert.equal(timer(tomorrow,now+87000000).notify,false);
});
test('A future deadline warns two hours ahead without waiting for another Gmail message',()=>{
  const start=ready();
  const early=timer(start,Date.parse('2026-12-30T18:59Z'));
  const alert=timer(early,Date.parse('2026-12-30T19:00Z'));
  assert.equal(alert.morning,false);assert.equal(alert.notify,true);
  assert.match(alert.body,/Due within 2 hours · Call/);
  assert.equal(timer(alert,Date.parse('2026-12-30T19:15Z')).notify,false);
});
test('Use sender wall time and reject missing clocks, invalid days and DST gaps or folds',()=>{
  assert.equal(deadline('5 pm tomorrow',now,zone),'2026-12-30T22:00:00.000Z');
  assert.equal(deadline('by Friday at 9:30 am',now,zone),'2027-01-01T14:30:00.000Z');
  assert.equal(deadline('2026-07-02 15:00',now,zone),'2026-07-02T19:00:00.000Z');
  for(const s of ['soon','tomorrow','today at 5','2026-03-08 02:30','2026-11-01 01:30','2026-02-30 12:00','2026-02-30T12:00Z','today at 5 pm PST'])
    assert.equal(deadline(s,now,zone),'',s);
});
test('Only approved sent text goes to AI. Quoted replies, attachments and report echoes stay out.',()=>{
  const msg=message();
  msg.payload={mimeType:'multipart/mixed',headers:[{name:'To',value:'private@example.com'}],
    parts:[part(first+'\nOn Tuesday someone wrote:\n'+second),{...part('secret attachment'),filename:'readme.txt'}]};
  const body=prepareMail([msg],plan,now).requests[0].body;
  assert.equal(body.store,false);assert.equal(body.tools,undefined);
  assert.deepEqual(JSON.parse(body.messages[1].content),{email:first});
  for(const labelIds of [['SENT'],['Label_1'],[...msg.labelIds,'TRASH']])
    assert.throws(()=>prepareMail([{...msg,labelIds}],plan,now));
  assert.throws(()=>prepareMail([{...msg,id:'unapproved'}],plan,now));
  const own=message('m1','3rd Eye · 2026-12-29');
  own.payload.headers=[{name:'Subject',value:'3rd Eye | Morning brief'}];
  assert.equal(prepareMail([own],plan,now).requests.length,0);
});
test('Unsupported bodies, invented quotes, invented deadlines and malformed responses cannot invent timers',()=>{
  for(const patch of [{quote:'I will pay you immediately.'},{deadline:'tomorrow at 11 am'},{action:'=SUM(A2)'}]){
    const r=collect([{...promise,...patch}]);
    assert.equal(r.length,1);assert.equal(r[0][10],'gap');assert.equal(r[0][3],'');
  }
  assert.equal(collect([promise,promise]).length,1);
  assert.equal(collect([])[0][10],'empty');
  const prep=prepareMail([{...message(),payload:{mimeType:'text/html'}}],plan,now);
  assert.equal(prep.extract,false);assert.equal(records(prep,[],zone)[0][10],'gap');
  assert.throws(()=>records(prepareMail([message()],plan,now),[{id:'m1',response:{}}],zone));
  assert.throws(()=>records(prepareMail([message()],plan,now),[],zone));
});
test('Concurrent edits, missing rows and cross-scope use fail closed. Operator closure is tied to one ID.',()=>{
  const old=next(ready()),edit=structuredClone(old);edit.values[2][11]='close m1.1';
  assert.throws(()=>scheduleBrief(old,edit,cfg,empty,[],now),/changed/);
  const out=scheduleBrief(edit,edit,cfg,empty,[],now);
  assert.equal(out.batch.data[0].values[2][2],'Closed by operator');
  assert.equal(out.batch.data[0].values[2].length,11);
  assert.match(out.brief,/1 open promise/);
  edit.values[2][11]='close m1.2';assert.throws(()=>ledger(edit,cfg));
  assert.throws(()=>ledger(old,{...cfg,scope:'ALL_SENT'}));
  old.values.pop();assert.throws(()=>ledger(old,cfg),/Missing ledger/);
});
test('Only a complete Sheets receipt enables the email branch',()=>{
  const r=ready(),res=receipt(r);
  assert.equal(checkWrite(res,r,id).notify,true);
  for(const patch of [{spreadsheetId:'wrong'},{totalUpdatedCells:1},{responses:[]}] )
    assert.throws(()=>checkWrite({...res,...patch},r,id));
  const quiet=scheduleBrief(raw,raw,{...cfg,send:false},plan,collect(),now);
  assert.equal(checkWrite(receipt(quiet),quiet,id).notify,false);
});
test('Large batches expose backlog and missing pages. A source gap is visible to the operator.',()=>{
  const p=planScan(raw,cfg,{messages:Array.from({length:22},(_,i)=>({id:'x'+i})),nextPageToken:'page'},'Label_1');
  assert.equal(p.ids.length,10);assert.equal(p.more,12);assert.ok(p.truncated);
  const r=scheduleBrief(raw,raw,cfg,{...plan,more:12,truncated:true},collect([{...promise,quote:'not a real quote'}]),now);
  assert.match(r.brief,/12 more/);assert.match(r.brief,/incomplete/);assert.match(r.brief,/source checks/);
});

// Exercise generated n8n JavaScript with fictional providers, including paired item routing.
function execute({input=raw,mail=[message()],answers=[ai(two)],scanAt=now,labels=true,listing,send=true}={}){
  const history={};
  const scope=values=>({all:()=>values.map(json=>({json})),first:()=>({json:values[0]}),itemMatching:i=>({json:values[i]})});
  class Clock extends Date{static now(){return scanAt}}
  const run=(name,items)=>{
    const fn=new Function('$input','$','Date',node(name).parameters.jsCode);
    return history[name]=fn(scope(items),key=>scope(history[key]),Clock).map(i=>i.json);
  };
  run('Authorize',[{...settings,enableSending:send}]);
  history['Read ledger']=[input];
  const [limit]=run('Limit mail scope',[labels?{labels:[{id:'Label_1',type:'user',name:'ThirdEyeAI'}]}:{error:true}]);
  const [plan]=limit.allowed?run('Plan scan',[listing||{messages:mail.map(({id})=>({id}))}]):run('Scope unavailable',[limit]);
  let batch;
  if(plan.fetch){
    run('Select messages',[plan]);
    const [prepared]=run('Prepare text',mail);
    if(prepared.extract){
      run('One request per message',[prepared]);
      batch=run('Check source quotes',answers);
    }else batch=run('Record unreadable sources',[prepared]);
  }else batch=run('Timers only',[plan]);
  run('Prepared rows',batch);
  const [out]=run('Rank and reserve',[input]);
  const [confirmed]=run('Confirm publication',[receipt(out)]);
  if(confirmed.notify){
    assert.throws(()=>run('Check Gmail receipt',[{error:true}]));
    const [saved]=run('Check Gmail receipt',[{id:'email_001'}]);
    assert.equal(saved.data[0].range,'Autopilot!I1');
    assert.equal(run('Finish',[{spreadsheetId:id,totalUpdatedCells:1}])[0].accepted,true);
  }
  return out;
}
test('Exported code processes independent messages, including no-promise results and replay',()=>{
  const out=execute({mail:[message('a','Thank you for calling.'),message('b')],answers:[ai([]),ai(two)]});
  const rows=ledger(next(out),cfg).rows;
  assert.deepEqual(rows.map(r=>r[0]),['a.1','b.1','b.2']);
  assert.deepEqual(rows.map(r=>r[10]),['empty','promise','promise']);
  assert.equal(execute({input:next(out),mail:[],scanAt:now+900000}).notify,false);
  assert.equal(execute({send:false}).notify,false);
});
test('Existing timers survive missing labels, broken listings, failed mail reads and model outages',()=>{
  const old=next(ready());
  for(const opts of [{labels:false},{listing:{error:true}},{mail:[{id:'new',error:true}]},
    {mail:[message('new')],answers:[{error:true}]}]){
    const r=execute({input:old,scanAt:now+7200000,...opts});
    assert.match(r.brief,/Coverage warning/);assert.match(r.brief,/Past due/);
    assert.equal(r.notify,true);assert.equal(ledger(next(r),cfg).rows.length,2);
  }
});
test('Unreadable mail is reported without inventing an action or requiring model output',()=>{
  const r=execute({mail:[{...message(),payload:{mimeType:'text/html'}}],answers:[]});
  assert.match(r.brief,/source checks incomplete/);assert.equal(ledger(next(r),cfg).rows[0][10],'gap');
});
