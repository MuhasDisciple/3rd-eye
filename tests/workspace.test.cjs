'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {refreshDraft}=require('../workspace/refresh.cjs');
const {readConfig,client}=require('../workspace/stripe.cjs');
const {classify}=require('../workspace/monitor.cjs');
const {evidence}=require('../workspace/proof.cjs');
const at='2026-06-11T13:00:00.000Z';
function fixture(){
  const terms={caseId:'PILOT-1',revision:'2',mailbox:'ops@example.com',eventId:'event1',title:'Fictional test',
    start:'2026-06-12T11:00:00-04:00',invoiceRef:'in_fictional',revisionToken:'REV-2',messageId:'message1',
    promisedAt:'2026-06-10T13:00:00Z',invoiceId:'in_sample',testCustomer:'sandbox@example.com',lineId:'il_tmp_123'};
  const google={observedAt:at,searchHits:[terms.messageId],
    event:{id:terms.eventId,organizer:{email:terms.mailbox},summary:terms.title,attendees:[],start:terms.start,
      status:'confirmed',transparency:'transparent',visibility:'private',reminders:{use_default:false}},
    message:{id:terms.messageId,labelIds:['SENT','INBOX'],internalDate:String(Date.parse(at)-60000),
      payload:{headers:[{name:'Subject',value:'Test '+terms.invoiceRef+' REV-2'},{name:'To',value:terms.mailbox}]}}};
  const stripe={observedAt:at,invoice:{object:'invoice',id:terms.invoiceId,customer_email:terms.testCustomer,
    currency:'usd',livemode:false,status:'draft',auto_advance:false,metadata:{third_eye_case:terms.caseId,third_eye_ref:terms.invoiceRef},
    lines:{has_more:false,data:[{id:terms.lineId,amount:0,livemode:false}]}}};
  return {terms,google,stripe};
}
function statuses(obj,now=at){
  return evidence(obj,now).decision.results.map(x=>x.status);
}
const pass=Array(5).fill('verified');
test('The private self-test binds different Stripe and internal invoice references',()=>{
  const f=fixture();
  assert.deepEqual(statuses(f),pass);
  f.stripe.invoice.lines.data[0].amount=15000;
  assert.deepEqual(statuses(f),pass.with(3,'mismatch'));
  f.stripe.invoice.auto_advance=true;
  assert.deepEqual(statuses(f),pass.with(3,'mismatch').with(4,'mismatch'));
  f.stripe.invoice.metadata.third_eye_case='another';
  assert.deepEqual(statuses(f),pass.with(3,'unknown').with(4,'unknown'));
});
test('Reject non-sandbox invoices and unverified draft lines',()=>{
  for(const mode of [true,undefined,'false']){
    const f=fixture();f.stripe.invoice.livemode=mode;assert.throws(()=>statuses(f),/test mode/);
    f.stripe.invoice.livemode=false;f.stripe.invoice.lines.data[0].livemode=mode;
    assert.equal(statuses(f)[3],'unknown');
  }
});
test('Stale reads, missing sources and ambiguous Gmail results cannot clear the case',()=>{
  const f=fixture();
  assert.deepEqual(statuses(f,'2026-06-11T13:30:01Z'),Array(5).fill('unknown'));
  f.stripe=null;
  assert.deepEqual(statuses(f),pass.with(3,'unknown').with(4,'unknown'));
  f.google.searchHits.push('second');
  assert.deepEqual(statuses(f),['verified','unknown','unknown','unknown','unknown']);
  f.google=null;
  assert.deepEqual(statuses(f),Array(5).fill('unknown'));
});
test('An outgoing message cannot prove inbox placement, and a private test cannot silently become a guest meeting',()=>{
  const f=fixture();
  f.google.message.labelIds=['SENT'];f.google.event.attendees=[{email:'external@example.com'}];
  assert.deepEqual(statuses(f),pass.with(0,'unknown').with(2,'unknown'));
  f.google.event.attendees=[];f.google.event.reminders=null;
  assert.equal(statuses(f)[0],'unknown');
  f.google.message.payload.headers[0].value='Revised invoice in_fictional REV-3';
  assert.equal(statuses(f)[1],'unknown');
});
test('Linked workflow status distinguishes historical success from changed, missing and intentionally failing workflows',()=>{
  const link={versionId:'v1'},w={versionId:'v1',errors:1,last:{status:'success',workflowVersionId:'v1'}};
  assert.equal(classify(w,link),'recovered');
  assert.equal(classify({...w,versionId:'v2'},link),'changed');
  assert.equal(classify({...w,last:null},link),'no history');
  assert.equal(classify({...w,missing:true},link),'missing');
  assert.equal(classify({...w,isArchived:1},link),'missing');
  assert.equal(classify({...w,last:{status:'success',workflowVersionId:'old'}},link),'older version');
  w.last.status='error';assert.equal(classify(w,link),'attention');
  assert.equal(classify(w,{...link,expectedFailure:true}),'test failure');
});
test('Stripe client refuses non-test keys, redirects, unexpected routes and unconfirmed mode',async()=>{
  assert.throws(()=>client('not-a-test-credential'));
  const call=client('rkcs_test_'+'f'.repeat(32),async(url,opt)=>{
    assert.equal(url,'https://api.stripe.com/v1/invoices/in_example');
    assert.equal(opt.redirect,'error');assert.equal(opt.method,'GET');
    return Response.json({livemode:true});
  });
  await assert.rejects(call('/invoices/in_example/../customers'),/Unsupported/);
  await assert.rejects(call('/invoices/in_example'),/test mode/);
});
test('A failed Stripe recheck invalidates old evidence without losing the approved identity',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'third-eye-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'stripe.json'),cfg=path.join(dir,'stripe.toml'),f=fixture();
  fs.writeFileSync(file,JSON.stringify({terms:f.terms,stripe:f.stripe}));
  fs.writeFileSync(cfg,'test_mode_api_key = "rkcs_test_'+'a'.repeat(32)+'"');
  const good=async()=>Response.json(f.stripe.invoice,{headers:{'request-id':'req_example'}});
  assert.equal(await refreshDraft(dir,cfg,good),true);
  assert.equal(JSON.parse(fs.readFileSync(file)).stripe.requestId,'req_example');
  for(const fail of [async()=>{throw Error('Offline')},async()=>Response.json({...f.stripe.invoice,id:'in_other'}),async()=>Response.json({...f.stripe.invoice,livemode:true})]){
    assert.equal(await refreshDraft(dir,cfg,fail),false);
    const stored=JSON.parse(fs.readFileSync(file));assert.equal(stored.stripe,null);assert.deepEqual(stored.terms,f.terms);
    assert.equal(await refreshDraft(dir,cfg,good),true);
  }
  fs.appendFileSync(cfg,'\ntest_mode_api_key = "rkcs_test_'+'b'.repeat(32)+'"');
  assert.throws(()=>readConfig(cfg),/single test-only/);
});
