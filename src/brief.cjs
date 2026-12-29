'use strict';

// Shared by Watch and the offline dashboard. Recompute from findings on import.
// Times are relative to the audit, never to when someone opens an old file.
function briefing(snapshot) {
  const at=Date.parse(snapshot.at);
  const cases=snapshot.cases.filter(c=>c.mode==='live');
  const sample=!cases.length, included=sample?snapshot.cases:cases;
  const attention=[],watching=[],confirmed=[];
  const labels={visit:'Visit date',fee:'Fee waiver',delivery:'Sent record',unbilled:'Invoice link',
    external:'Imported record',finalization:'Billing schedule'};
  const events=snapshot.events||[];
  const clean=s=>String(s).replace(/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]+/g,' ').trim().slice(0,160);
  const checked=new Set(), jobIds=new Set();
  let unknown=0,checks=0,problems=0;
  for(const c of included){
    if(jobIds.has(c.id))throw Error('Duplicate job in report.');
    jobIds.add(c.id);
    const item={index:snapshot.cases.indexOf(c),id:c.id,owner:c.owner,customer:c.customer};
    const open=[];
    for(const f of c.findings){
      if(checked.has(f.finding_id))throw Error('Duplicate check in report.');
      checked.add(f.finding_id);
      checks++;
      if(f.status==='verified'){
        const changed=events.some(e=>e.kind==='verified'&&e.id===f.finding_id&&e.to==='verified'&&
          e.observedAt===f.observed_at&&e.after===f.evidence&&Date.parse(e.observedAt)<=at&&
          (!e.priorAt||Date.parse(e.priorAt)<Date.parse(e.observedAt)));
        confirmed.push({...item,check:f.check,label:labels[f.check],detail:f.detail,changed});
      }else if(f.status==='pending'){
        watching.push({...item,label:labels[f.check],detail:f.detail});
      }else{
        if(f.status==='unknown')unknown++;
        else problems++;
        open.push(f);
      }
    }
    if(!open.length)continue;
    const urgent=open.some(f=>f.priority==='urgent');
    const ack=open.every(f=>f.review==='acknowledge');
    const requested=open.some(f=>f.review==='request_recheck');
    const get=k=>open.find(f=>f.check===k);
    const timer=get('finalization'),fee=get('fee'),mail=get('delivery');
    // This timestamp and amount are from the audit's fixed messages, never an imported note.
    const target=Date.parse(timer?.detail.match(/Scheduled (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)\.$/)?.[1]);
    const minutes=Number.isFinite(target)?Math.ceil((target-at)/60000):null;
    const amount=fee?.detail.match(/^(?:Draft invoice risk\. )?(\$\d+\.\d\d) remains on the invoice\./)?.[1]?.replace(/\.00$/,'');
    const first=open.slice().sort((a,b)=>Number(b.priority==='urgent')-Number(a.priority==='urgent')||
      Number(a.status==='unknown')-Number(b.status==='unknown'))[0];
    let title=labels[first.check]+' needs review',reason=first.detail;
    let next=first.next||'Check the source record and rerun verification.';
    if(timer && (timer.status==='unknown'||(minutes!==null&&minutes<=0))){
      title='Check the invoice status now';
      reason='The scheduled billing time has passed. The invoice may still include a disputed fee.';
      next='Read the current invoice before deciding whether a correction is needed.';
    }else if(fee?.status==='mismatch'&&(urgent||first===fee)){
      const draft=fee.detail.startsWith('Draft invoice risk.');
      title=(amount?amount+' remains':'A waived fee remains')+' on the '+(draft?'draft':'invoice');
      reason=draft&&minutes>0?'At the last check, the draft was set to finalize in '+minutes+' minute'+(minutes===1?'':'s')+'.':
        'The invoice line does not match the agreed waiver.';
      next=draft?'Ask billing to hold the draft and verify the fee in Stripe. 3rd Eye has not placed a hold.':fee.next;
    }else if(first.check==='unbilled'&&first.status==='overdue'){
      title='No invoice has been linked after 24 hours';
      reason='The job is marked complete. It may already be covered by another invoice.';
    }else if(first.check==='visit'&&first.status==='mismatch'){
      title='The appointment dates disagree';
    }else if(first.check==='delivery'&&first.status==='unknown'){
      title='Dispatch of the revised invoice remains unverified';
      reason='The scan found no matching sent record. The email may already have been sent.';
      next=fee?'Verify the waiver first, then check the sent folder before resending.':
        'Check the sent folder for the right invoice revision before resending.';
    }
    if(mail?.status==='unknown'&&first!==mail)reason+=' Dispatch of the revised invoice remains unverified.';
    const other=open.filter(f=>f!==first&&f!==timer&&f!==fee&&f!==mail);
    const note=['Dear '+clean(c.owner)+',','Please review '+clean(c.id)+'. '+title+'. '+reason,
      next+(other.length?' Please also review the remaining checks for this job.':''),'Thank you.'].join('\n\n');
    attention.push({...item,urgent,ack,requested,title,reason,next,minutes,open:open.length,note,
      labels:open.map(f=>labels[f.check])});
  }
  attention.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||
    (a.minutes??Infinity)-(b.minutes??Infinity)||Number(a.ack)-Number(b.ack)||
    Number(b.requested)-Number(a.requested)||a.id.localeCompare(b.id));
  confirmed.sort((a,b)=>Number(b.changed)-Number(a.changed));
  const recent=confirmed.filter(r=>r.changed);
  const omitted=snapshot.cases.length-included.length;
  const removed=events.filter(e=>e.kind==='absent'&&
    (sample||/^Terms [A-Za-z0-9_-]+ \/ live \/ /.test(e.before))).length;
  const n=attention.length;
  const late=confirmed.filter(r=>/ after the deadline\./.test(r.detail)).length;
  const summary=!included.length?'No jobs to assess.':n?n+(n===1?' job needs':' jobs need')+' review.':
    watching.length?'No immediate issues flagged. Some checks are still pending.':
    removed?'Review checks missing from the latest scan.':
    late?'No open issues. '+late+(late===1?' promise was':' promises were')+' kept late.':'All listed checks were verified at this scan.';
  const lines=[(sample?'Sample':'Live')+' brief · '+snapshot.at+' · Refresh after 30 minutes or before acting.',
    summary+' '+confirmed.length+' of '+checks+' checks verified. '+unknown+' unverified. '+watching.length+' pending.'];
  if(omitted)lines.push(omitted+(omitted===1?' sample job':' sample jobs')+' excluded from this brief.');
  if(recent.length)lines.push('Newly verified since the previous scan · '+recent.slice(0,3).map(r=>clean(r.id)+' '+r.label.toLowerCase()).join(', ')+(recent.length>3?' and '+(recent.length-3)+' more.':'.'));
  if(removed)lines.push(removed+(removed===1?' check disappeared.':' checks disappeared.')+' Review changes separately.');
  for(const r of attention.slice(0,3)){
    lines.push((r.urgent?'Urgent':'Review')+' · '+clean(r.id)+' · '+clean(r.owner)+(r.ack?' · Acknowledged':'')+
      (r.requested?' · Recheck requested':'')+' — '+r.title+'. '+clean(r.reason)+' '+clean(r.next));
  }
  if(n>3)lines.push((n-3)+(n===4?' more job':' more jobs')+' in Alerts.');
  return {sample,omitted,summary,attention,watching,confirmed,unknown,problems,checks,removed,text:lines.join('\n')};
}
module.exports={briefing};
