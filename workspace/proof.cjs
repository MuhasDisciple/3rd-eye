'use strict';
const {adapt}=require('../src/adapter.cjs');
const {evaluate}=require('../src/gate.cjs');

// A private operator appointment is deliberately separate from a guest booking.
// Gmail checks the local invoice reference. Stripe must independently link it.
function evidence(input, now) {
  const {terms:t,google:g,stripe:s}=input;
  const checks=[],observations=[];
  const {caseId,revision}=t;
  function add(key,source,record,expected,actual,proofId,observedAt){
    checks.push({key,source,record,expected,maxAgeSeconds:1800});
    if(actual!==undefined)observations.push({key,source,record,actual,ok:true,caseId,revision,proofId,observedAt});
  }
  const cfg={customerEmail:t.mailbox,eventId:t.eventId,invoiceId:t.invoiceRef,revisionToken:t.revisionToken,promisedAt:t.promisedAt};
  const e=g?.event, m=g?.message;
  const visit=e && e.id===t.eventId && e.status==='confirmed' && e.summary===t.title &&
    e.organizer?.email===t.mailbox && Array.isArray(e.attendees) && e.attendees.length===0 &&
    typeof e.start==='string' && Number.isFinite(Date.parse(e.start)) && e.transparency==='transparent' &&
    e.visibility==='private' && e.reminders?.use_default===false && !e.reminders?.overrides?.length;
  add('appointment','Calendar',t.eventId,t.start,visit?e.start:undefined,e?.id,g?.observedAt);
  const hit=m && m.id===t.messageId && g.searchHits?.length===1 && g.searchHits[0]===m.id;
  const sent=hit && adapt(cfg,null,null,m,g.observedAt).delivery;
  add('sent','Gmail',t.invoiceRef+'/'+t.revisionToken,true,sent?true:undefined,m?.id,g?.observedAt);
  const inbox=sent && m.labelIds.includes('INBOX') && !m.labelIds.includes('TRASH');
  add('selfInbox','Gmail',t.messageId,true,inbox?true:undefined,m?.id,g?.observedAt);
  const b=s?.invoice;
  if(b && b.livemode!==false)throw Error('Stripe test mode must be confirmed.');
  const linked=b && b.id===t.invoiceId && b.metadata?.third_eye_case===caseId &&
    b.metadata?.third_eye_ref===t.invoiceRef && b.status==='draft' && b.object==='invoice' &&
    /^in_[a-zA-Z0-9]+$/.test(t.invoiceId) && /^il_[a-zA-Z0-9_]+$/.test(t.lineId);
  const line=b?.lines?.data?.find?.(l=>l?.id===t.lineId);
  const fee=linked && line?.livemode===false && adapt({invoiceId:t.invoiceId,feeLineId:t.lineId,customerEmail:t.testCustomer},null,b,null,s.observedAt).fee;
  add('waiver','Stripe',t.invoiceRef,0,fee?fee.cents:undefined,b?.id,s?.observedAt);
  add('autoAdvance','Stripe',t.invoiceRef,false,linked && typeof b.auto_advance==='boolean'?b.auto_advance:undefined,b?.id,s?.observedAt);
  const policy={caseId,revision,checks,observations};
  return {policy,decision:evaluate(policy,now)};
}
module.exports={evidence};
