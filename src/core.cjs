'use strict';
// These functions are also serialized verbatim into the n8n demo.
// The approved terms (cfg) are independent of evidence about actual performance.
function example() {
  const cfg = {
    customer:'John Rivera', job:'JOB-104', customerEmail:'john@example.com',
    quote:'I moved your visit to Friday, June 12 and waived the $150 installation fee. I’ll send the revised invoice by 5 pm tomorrow.',
    source:'Sent email · June 9, 2026 · M-81', promisedAt:'2026-06-09T15:00:00.000Z',
    deadline:'2026-06-10T21:00:00.000Z', expectedDate:'2026-06-12',
    eventId:'evt104', invoiceId:'in_104', feeLineId:'il_104', feeCents:15000, revisionToken:'REV-2'
  };
  const now='2026-06-11T13:00:00.000Z';
  const snapshot={
    observedAt:now,
    visit:{id:'evt104',date:'2026-06-12',proof:'Calendar · evt104 · confirmed for June 12'},
    fee:{id:'in_104',cents:15000,proof:'Invoice in_104 · installation line il_104 · v1'},
    delivery:{id:'in_104',sentAt:null,complete:true,proof:'Demo outbox · in_104 · REV-2 absent in complete log'}
  };
  return {cfg,now,snapshot};
}

function verify(cfg,snap,now) {
  const stamp = Date.parse(now);
  const age = stamp - Date.parse(snap?.observedAt);
  const fresh = Number.isFinite(age) && age >= 0 && age <= 30*60*1000;
  const money = n => '$'+(n/100).toFixed(2);
  const output=[];
  function check(key,title,system,item,expectedId,decide) {
    const base={key,title,system};
    const unknown = detail => ({...base,status:'unknown',detail,evidence:'New evidence required'});
    if (!fresh) return output.push(unknown('The last check is missing or out of date. Refresh before deciding.'));
    if (!item || item.id!==expectedId || typeof item.proof!=='string' || !item.proof.trim()) {
      return output.push(unknown(key==='delivery' && stamp>Date.parse(cfg.deadline) ?
        'The deadline passed. No matching sent record was verified. Check the outbox before resending.' :
        'No reliable match for this record. Check access and source IDs.'));
    }
    const result=decide(item);
    output.push(result ? {...base,evidence:item.proof,status:result[0],detail:result[1]} :
      unknown('The record is ambiguous. Review the original source.'));
  }
  check('visit','Visit moved to '+cfg.expectedDate,'Google Calendar',snap?.visit,cfg.eventId,item=>{
    if (!/^\d{4}-\d\d-\d\d$/.test(item.date) || !Number.isFinite(Date.parse(item.date)) ||
        new Date(item.date).toISOString().slice(0,10)!==item.date) return null;
    return item.date===cfg.expectedDate ? ['verified','The confirmed visit matches the promised date.'] :
      ['mismatch','Calendar shows '+item.date+' instead of '+cfg.expectedDate+'.'];
  });
  check('fee',money(cfg.feeCents)+' fee waived','Stripe',snap?.fee,cfg.invoiceId,item=>{
    if(!Number.isSafeInteger(item.cents)||item.cents<0) return null;
    return item.cents===0 ? ['verified','The tracked invoice line is now $0.00.'] :
      ['mismatch',money(item.cents)+' remains on the invoice. Review before it goes out.'];
  });
  check('delivery','Revised invoice sent','Gmail',snap?.delivery,cfg.invoiceId,item=>{
    const sent=Date.parse(item.sentAt), due=Date.parse(cfg.deadline);
    if(Number.isFinite(sent) && sent>=Date.parse(cfg.promisedAt) && sent<=Date.parse(snap.observedAt)){
      return ['verified','A matching sent record was found'+(sent>due?' after the deadline.':'.')+' Receipt is unconfirmed.'];
    }
    // A missing search hit is never sufficient negative evidence. Only the
    // complete simulated outbox can make this assertion in the starter.
    if(item.complete===true && item.sentAt===null) return stamp>due ?
      ['overdue','The deadline passed and the complete demo log has no revised invoice.'] :
      ['pending','No sent record yet. The deadline has not passed.'];
    return null;
  });
  return output;
}

function approveDemo(cfg,snap,now,action) {
  const next=JSON.parse(JSON.stringify(snap));
  const before=verify(cfg,next,now);
  const fee=before.find(x=>x.key==='fee').status;
  if(action==='fee' || action==='race') {
    if (fee==='verified') return {next,note:'Skipped a duplicate adjustment. The fee was already zero.',writes:0};
    if (fee!=='mismatch' || next.fee.cents!==cfg.feeCents) throw Error('Fee changed. Review again.');
    if(action==='race') {
      next.fee={...next.fee,cents:0,proof:'Invoice in_104 · line il_104 · v2 · corrected by staff'};
    }
    // Fetch current state again after the simulated approval delay.
    const live=verify(cfg,next,now)[1];
    if(live.status==='verified') return {next,note:'A teammate already waived the fee. Recheck prevented a second adjustment.',writes:0};
    if(live.status!=='mismatch'||next.fee.cents!==cfg.feeCents) throw Error('Approval no longer matches.');
    next.fee={...next.fee,cents:0,proof:'Invoice in_104 · line il_104 · v2 · demo adjustment'};
    if(verify(cfg,next,now)[1].status!=='verified') throw Error('Could not confirm the new amount.');
    return {next,note:'Approved the simulated waiver and confirmed the line now reads $0.00.',writes:1};
  }
  if(action==='send') {
    if(before[2].status==='verified') return {next,note:'Skipped duplicate sent record.',writes:0};
    if(fee!=='verified'||before[2].status!=='overdue') throw Error('Recheck billing and delivery first.');
    next.delivery={id:cfg.invoiceId,sentAt:now,proof:'Simulated sent record M-93 · in_104 · REV-2'};
    if(verify(cfg,next,now)[2].status!=='verified') throw Error('Could not verify the sent record.');
    return {next,note:'Recorded and verified a simulated send. No email left this computer.',writes:1};
  }
  throw Error('Unknown demo action.');
}
module.exports={example,verify,approveDemo};
