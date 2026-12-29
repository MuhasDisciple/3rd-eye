'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {buildDiscover}=require('../src/discover.cjs');
const w=JSON.parse(JSON.stringify(buildDiscover()));
const at=name=>w.nodes.find(n=>n.name===name);
const params=name=>at(name).parameters;
function run(name,rows,prior={}) {
  const pack=items=>({first:()=>({json:items[0]}),all:()=>items.map(json=>({json})),itemMatching:i=>({json:items[i]})});
  return new Function('$input','$',params(name).jsCode)(pack(rows),key=>pack(prior[key])).map(i=>i.json);
}
const cfg={enableAI:true,gmailLabel:'ThirdEyeAI',spreadsheetUrl:'https://docs.google.com/spreadsheets/d/fictional/edit'};
const msg={id:'abc',labelIds:['SENT','Label_2'],internalDate:String(Date.now()-60000),
  snippet:'I will send the revised quote tomorrow.',payload:{headers:[{name:'Subject',value:'=private subject'},{name:'To',value:'private@example.com'}]}};
const prior={'Match ThirdEyeAI':[{labelId:'Label_2'}],'Skip known messages':[{id:'abc'}]};
const extraction=()=>run('Prepare extraction',[msg],prior)[0];
const ai=change=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({candidate:true,
  quote:msg.snippet,action:'Send the revised quote',deadline_text:'tomorrow',owner:'',...change})}}]});

test('manual opt-in precedes every provider and only Candidates can be written',()=>{
  assert.equal(w.active,false);
  assert.equal(w.nodes[0].parameters.content.split('\n')[0],'This is GPT Astra speaking for anthony.');
  const config=Object.fromEntries(params('Discovery settings').assignments.assignments.map(a=>[a.name,a.value]));
  assert.equal(config.enableAI,false);
  assert.deepEqual(run('Require opt-in',[config]),[]);
  assert.deepEqual(run('Require opt-in',[{...cfg,enableAI:'true'}]),[]);
  assert.throws(()=>run('Require opt-in',[{...cfg,gmailLabel:'in:all'}]),/ThirdEyeAI/);
  assert.throws(()=>run('Require opt-in',[{...cfg,spreadsheetUrl:'https://example.com'}]),/spreadsheetUrl/);
  assert.equal(run('Require opt-in',[cfg])[0].authorized,true);
  let name='Scan manually';
  const path=[];
  while(name){assert.ok(at(name) && !path.includes(name));path.push(name);name=w.connections[name]?.main[0][0].node;}
  assert.equal(path.length,w.nodes.filter(n=>!n.type.endsWith('.stickyNote')).length);
  assert.deepEqual(path.slice(0,3),['Scan manually','Discovery settings','Require opt-in']);
  const sheets=w.nodes.filter(n=>n.type.endsWith('.googleSheets'));
  assert.ok(sheets.every(n=>n.parameters.sheetName.value==='Candidates'));
  assert.deepEqual(sheets.map(n=>n.parameters.operation),['read','read','appendOrUpdate']);
  const write=params('Save candidates');
  assert.equal(write.options.cellFormat,'RAW');
  assert.deepEqual(write.columns.matchingColumns,['message_id']);
  assert.deepEqual(Object.keys(write.columns.value),['message_id','subject','quote','action','deadline_text','owner','source_link']);
  const http=w.nodes.filter(n=>n.type.endsWith('.httpRequest')).map(n=>n.parameters);
  assert.equal(http.length,4);
  assert.ok(http.slice(0,3).every(n=>n.method==='GET' && n.nodeCredentialType==='gmailOAuth2'));
  assert.equal(http[3].nodeCredentialType,'openAiApi');
  assert.equal(http[3].url,'https://api.openai.com/v1/chat/completions');
  assert.doesNotMatch(JSON.stringify(params('Read snippets')),/\b(?:raw|body|parts|attachments)\b/);
});

test('only labeled recent Sent snippets from previously unseen IDs reach the model',()=>{
  assert.throws(()=>run('Match ThirdEyeAI',[{labels:[]}]),/ThirdEyeAI/);
  const labels=run('Match ThirdEyeAI',[{labels:[{name:'ThirdEyeAI',id:'Label_2',type:'user'}]}]);
  assert.equal(labels[0].labelId,'Label_2');
  const messages=[{id:'old'},{id:'abc'},{id:'abc'},{id:'../x'},...Array.from({length:20},(_,i)=>({id:String(i)}))];
  const ids=run('Skip known messages',[{messages}],{'Read candidates':[{message_id:'old',review:'Done'}]});
  assert.equal(ids.length,10);
  assert.deepEqual(ids.slice(0,2),[{id:'abc'},{id:'0'}]);
  for(const overrides of [{id:'other'},{labelIds:['SENT']},{labelIds:['Label_2']},{labelIds:[...msg.labelIds,'TRASH']},
    {internalDate:'0'},{snippet:''}]) assert.deepEqual(run('Prepare extraction',[{...msg,...overrides}],prior),[]);
  const {body}=extraction();
  assert.deepEqual(JSON.parse(body.messages[1].content),{snippet:msg.snippet});
  assert.doesNotMatch(JSON.stringify(body),/private|Label_2/);
  assert.equal(body.response_format.json_schema.strict,true);
  assert.equal(body.store,false);
  assert.equal(body.tools,undefined);
});

test('grounding rejects fabricated quotes, restrictive review mapping survives concurrent additions',()=>{
  const verify=response=>run('Require exact quote',[response],{'Prepare extraction':[extraction()]});
  for(const response of [ai({candidate:false}),ai({quote:'We will send it today.'}),ai({quote:'tomorrow'}),{}, {choices:[{finish_reason:'stop',message:{content:'bad JSON'}}]}])
    assert.deepEqual(verify(response),[]);
  const [candidate]=verify(ai({owner:'Invented',action:'=bad'}));
  assert.equal(candidate.quote,msg.snippet);
  assert.equal(candidate.deadline_text,'tomorrow');
  assert.equal(candidate.owner,'');
  assert.equal(candidate.subject,"'=private subject");
  assert.equal(candidate.action,"'=bad");
  assert.equal(candidate.review,undefined);
  assert.equal(verify(ai({deadline_text:'next month'}))[0].deadline_text,'');
  const rows={'Require exact quote':[candidate,candidate]};
  assert.deepEqual(run('Skip concurrent additions',[],rows),[candidate]);
  assert.deepEqual(run('Skip concurrent additions',[{message_id:'abc',review:'Approved'}],rows),[]);
});
