'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {buildGoogle,refresh,checkTemplate,observations}=require('../workspace/google.cjs');
const {evidence}=require('../workspace/proof.cjs');
const terms={caseId:'Trial-1',revision:'1',mailbox:'operator@example.com',eventId:'test001',title:'Private test',
  start:'2026-05-14T09:00:00-04:00',invoiceRef:'in_01',revisionToken:'REV-2',messageId:'f0001',promisedAt:'2026-05-12T09:00:00Z'};
const at='2026-05-12T11:00:00Z';
function fixture(){
  const w=buildGoogle(terms);w.versionId='v1';
  const event={id:terms.eventId,start:{dateTime:'2026-05-14T13:00:00Z'},organizer:{email:terms.mailbox},
    summary:terms.title,visibility:'private',transparency:'transparent',status:'confirmed',reminders:{useDefault:false}};
  const search={messages:[{id:terms.messageId}]};
  const message={id:terms.messageId,labelIds:['SENT','INBOX','UNREAD','Label_private'],internalDate:String(Date.parse(at)-60000),
    payload:{headers:[{name:'To',value:terms.mailbox},{name:'Subject',value:'in_01 REV-2'},{name:'From',value:'private address'}],
    body:{data:'private text'}}};
  const run={};
  for(const [i,n] of w.nodes.filter(n=>n.type.endsWith('.httpRequest')).entries()){
    const type=n.parameters.nodeCredentialType;
    n.credentials={[type]:{id:'fixture'+type}};
    run[n.name]=[{data:{main:[[{json:[event,search,message][i]}]]}}];
  }
  return {w,event,search,message,run};
}
function check(f){
  const google=observations(terms,f.run,at);
  return evidence({terms,google},at).decision.results.slice(0,3).map(r=>r.status);
}
function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'google-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'google.json');
  fs.writeFileSync(file,JSON.stringify({terms,google:{observedAt:'2020-01-01T00:00:00Z'}}));
  return file;
}
test('The Google reader has only three fixed GETs and no reusable credentials in its export',()=>{
  const template=buildGoogle(terms);
  assert.equal(template.active,false);
  assert.ok(!template.id&&template.nodes.every(n=>!n.credentials));
  const reads=template.nodes.filter(n=>n.type.endsWith('.httpRequest'));
  assert.equal(reads.length,3);
  assert.ok(reads.every(n=>n.parameters.method==='GET'&&n.parameters.options.redirect.redirect.followRedirects===false));
  assert.equal(new URL(reads[0].parameters.url).pathname,'/calendar/v3/calendars/primary/events/test001');
  const search=new URL(reads[1].parameters.url);
  assert.match(search.searchParams.get('q'),/in:sent to:me subject:"in_01" subject:"REV-2"/);
  assert.equal(search.searchParams.get('maxResults'),'2');
  assert.deepEqual(new URL(reads[2].parameters.url).searchParams.getAll('metadataHeaders'),['To','Subject']);
  assert.throws(()=>buildGoogle({...terms,eventId:'../another'}));
});
test('The local reader refuses changed requests, extra nodes, pinned data or mixed mailboxes before execution',t=>{
  const file=setup(t),before=fs.readFileSync(file,'utf8');
  const {w}=fixture();checkTemplate(w,terms);
  for(const mutate of [
    w=>w.activeVersionId='v1',w=>w.settings.errorWorkflow='another',w=>w.nodes.push({...w.nodes[0]}),w=>w.nodes[1].parameters.method='POST',
    w=>w.nodes[1].parameters.url+='&more=1',w=>delete w.nodes[2].credentials,w=>w.pinData={anything:[{}]},
    w=>w.nodes[3].credentials.gmailOAuth2.id='another',w=>delete w.connections['Run manually']
  ]){
    const current=structuredClone(w);mutate(current);
    assert.throws(()=>refresh(file,'Example',()=>current,()=>assert.fail('unexpected read')),/unchanged/);
    assert.equal(fs.readFileSync(file,'utf8'),before);
  }
});
test('Only the intended record and minimal Google metadata enter a local verification',()=>{
  const f=fixture(),google=observations(terms,f.run,at);
  assert.doesNotMatch(JSON.stringify(google),/private text|private address|Label_private|UNREAD/);
  assert.deepEqual(check(f),['verified','verified','verified']);
  f.event.start.dateTime='2026-05-14T13:30:00Z';
  assert.equal(check(f)[0],'mismatch');
  f.event.attendeesOmitted=true;assert.equal(check(f)[0],'unknown');
  f.event.attendeesOmitted=false;f.event.attendees=[{}];assert.equal(check(f)[0],'unknown');
});
test('Search ambiguity, pagination, wrong message ID and provider errors invalidate only the affected evidence',()=>{
  for(const mutate of [
    f=>f.search.messages.push({id:'f0002'}),f=>f.search.nextPageToken='more',f=>f.message.id='f0002',
    f=>f.search.error={code:403},f=>f.run['Read test headers'].push({})
  ]){
    const f=fixture();mutate(f);assert.deepEqual(check(f),['verified','unknown','unknown']);
  }
  const f=fixture();f.message.labelIds=['SENT'];assert.deepEqual(check(f),['verified','verified','unknown']);
});
test('A failed request or changed version retires old evidence without undoing a concurrent refresh',t=>{
  const file=setup(t),{w,run}=fixture();
  const read=()=>JSON.parse(fs.readFileSync(file));
  assert.equal(refresh(file,'Example',()=>w,()=>run),3);
  assert.deepEqual(read().terms,terms);
  assert.throws(()=>refresh(file,'Example',()=>w,()=>{throw Error('Offline')}),/Offline/);
  assert.equal(read().google,null);
  assert.equal(refresh(file,'Example',()=>w,()=>run),3);
  let reads=0;
  assert.equal(refresh(file,'Example',()=>({...w,versionId:'v'+(++reads)}),()=>run),0);
  assert.equal(read().google,null);
  assert.throws(()=>refresh(file,'Example',()=>w,()=>{fs.writeFileSync(file,JSON.stringify({terms,google:'new'}));return run}),/No overwrite/);
  assert.equal(read().google,'new');
});
