'use strict';
const {verify,example}=require('./core.cjs');
const {jobs,binding,configure}=require('./book.cjs');
const {bridge}=require('./bridge.cjs');

function audit(book,at){
  const list=jobs(book), out={Findings:[],Alerts:[],Memory:[],Health:[]};
  const prev=new Map(),current=new Set(),seen=new Set();
  for(const row of book.Findings||[]){
    if(!row.finding_id)continue;
    if(prev.has(row.finding_id))throw Error('Duplicate finding detected. Restore the Findings tab.');
    prev.set(row.finding_id,row);
  }
  const clean=v=>String(v||'').trim().replace(/[\u0000-\u001f]/g,' ').replace(/^[=+@-]/,"'$&").slice(0,1600);
  function remember(job,source,id,title,detail,evidence,time) {
    const memory_id=job.job_id+':'+id;
    if(seen.has(memory_id))throw Error('Duplicate imported evidence. Remove duplicate exports for '+job.job_id+'.');
    seen.add(memory_id);
    out.Memory.push({memory_id,job_id:job.job_id,source,title:clean(title),detail:clean(detail),evidence:clean(evidence),observed_at:time||'',active:'yes'});
  }
  function add(job,key,status,detail,evidence,time,next,urgent=false,suffix=''){
    const finding_id=job.job_id+':'+key+suffix, prior=prev.get(finding_id);
    if(current.has(finding_id))throw Error('Duplicate finding key.');
    current.add(finding_id);
    const row={finding_id,job_id:job.job_id,check:key,customer:clean(job.customer),status,detail:clean(detail),
      evidence:clean('Terms '+job.terms_revision+' / '+job.mode+' / '+evidence),observed_at:time||'',owner:clean(job.owner),active:'yes'};
    const same=prior&&Object.keys(row).every(k=>k==='observed_at'||prior[k]===row[k]);
    // A stable revision suppresses duplicate notices. Retired identifiers get a new revision on re-entry.
    row.revision=same&&prior.revision?String(prior.revision):'r'+Date.parse(at);
    if(!same&&prior&&row.revision===prior.revision)row.revision+='a';
    out.Findings.push(row);
    if(status==='verified'||status==='pending')return;
    const last=(book.Reviews||[]).filter(v=>v.finding_id===finding_id&&String(v.revision)===row.revision&&
      ['acknowledge','request_recheck'].includes(v.decision)).at(-1);
    out.Alerts.push({finding_id,revision:row.revision,job_id:row.job_id,priority:urgent?'urgent':'review',
      owner:row.owner,issue:row.detail,next_step:clean(next),observed_at:at,review:last?.decision||'none',mode:job.mode});
  }
  for(const j of list){
    const c=configure(j),sample=j.mode==='sample',now=sample?example().now:at;
    const records=(book.Evidence||[]).filter(r=>r.job_id===j.job_id&&r.terms_revision===j.terms_revision&&
      r.binding===(sample?'sample':binding(j)));
    let snap={};
    if(records.length===1) {
      try {
        const s=JSON.parse(records[0].snapshot_json);
        if(typeof s?.observedAt==='string' && s.observedAt===records[0].observed_at) snap=s;
      }catch{}
    }
    if(!sample&&snap.delivery)delete snap.delivery.complete;
    const age=Date.parse(now)-Date.parse(snap.observedAt);
    const fresh=age>=0&&age<=1800000;
    remember(j,'terms','promise','Approved commitment',j.promise,j.source,j.promised_at);
    const checks=verify(c,snap,now);
    const blocked=c.feeCents>0&&checks[1].status!=='verified';
    const nowMs=Date.parse(now);
    for(const check of checks){
      const {key,status,evidence}=check;
      if((key==='visit'&&!c.expectedDate)||(key==='fee'&&!c.feeCents)||(key==='delivery'&&!c.deadline))continue;
      let detail=check.detail;
      let urgent=false,next='Obtain a fresh source record and rerun verification.';
      if(key==='visit'&&status==='mismatch'){
        next='Confirm the visit date with dispatch before a reminder is sent.';urgent=true;
      }
      if(key==='fee'&&status==='mismatch'){
        urgent=true;
        if(snap.stage==='draft'){
          const finalizes=Number(snap.autoFinalizeAt);
          detail='Draft invoice risk. '+detail+(finalizes>0&&Number.isFinite(new Date(finalizes*1000).getTime())?
            ' Scheduled finalization '+new Date(finalizes*1000).toISOString()+'.':'');
          next='Ask billing to hold this draft, review the tracked fee and recheck Stripe. No hold has been applied.';
        }else next='Review the posted line with billing. Confirm any adjustment before sending another invoice.';
      }
      if(key==='delivery'&&status!=='verified'){
        if(blocked&&fresh){
          detail='Billing is unresolved. '+detail;
          next='Confirm the waiver first. Check the outbox before contacting the customer.';
          urgent=true;
        }else if(nowMs>=Date.parse(c.deadline)-2*3600000){
          urgent=true;next='Review the sent folder and invoice revision before the next contact.';
        }
      }
      add(j,key,status,detail,evidence,snap.observedAt,next,urgent);
    }
    // A deadline crossing must resurface even when somebody acknowledged the fee.
    if(c.feeCents && fresh && snap.stage==='draft' && snap.fee?.id===c.invoiceId &&
       Number.isSafeInteger(snap.autoFinalizeAt) && snap.autoFinalizeAt>0 &&
       snap.autoFinalizeAt<253402300800 && checks[1].status==='mismatch'){
      const target=snap.autoFinalizeAt*1000;
      const passed=target<=nowMs, soon=target-nowMs<=30*60000;
      const title=passed?'Finalization time reached. Actual invoice state is unknown.':
        soon?'Automatic finalization within 30 minutes.':'Automatic finalization scheduled.';
      add(j,'finalization',passed?'unknown':'mismatch',title+' The disputed fee may be billed. Scheduled '+new Date(target).toISOString()+'.',
        'Stripe draft '+c.invoiceId+' / '+snap.fee.proof,snap.observedAt,
        passed?'Read the latest invoice status before deciding on a remedy.':
        'Request a billing hold and verify the invoice again. No hold has been applied.',soon);
    }
    if(j.billable_completed_at){
      const ms=nowMs-Date.parse(j.billable_completed_at);
      const status=!j.invoice_id?(ms>=86400000?'overdue':'pending'):
        fresh&&snap.invoiceLinked===true&&snap.invoiceId===j.invoice_id?'verified':'unknown';
      const detail=status==='verified'?'The completed job has a matching invoice record. Payment remains a separate check.':
        j.invoice_id?'The invoice link could not be confirmed.':
        status==='overdue'?'Completed billable work has no linked invoice after 24 hours.':'The job is inside the 24-hour billing window.';
      add(j,'unbilled',status,detail,j.invoice_id||'Job record / completed '+j.billable_completed_at,
        j.invoice_id?snap.observedAt:j.billable_completed_at,'Check for an existing, bundled or exempt invoice before creating one.',status==='overdue');
    }
    for(const [i,r] of (book.Imports||[]).entries()){
      if(r.enabled!=='yes'||r.job_id!==j.job_id)continue;
      let items;
      try{
        if(r.payload_json.length>45000)throw Error('Split this export into smaller records.');
        items=bridge(r.source,JSON.parse(r.payload_json));
      }catch{
        add(j,'external','unknown','One external record could not be read. Independent checks continued.',
          'Imports row '+(i+2),at,'Check the export format and job assignment.',false,':invalid:'+(i+2));
        continue;
      }
      for(const item of items){
        const detail=(item.customer?'Source account '+item.customer+' / ':'')+item.detail;
        remember(j,r.source,item.id,item.title,detail,item.evidence,item.observed_at);
        if(item.concern)add(j,'external','unknown','Review imported evidence. '+item.title+' / '+detail,
          item.evidence,item.observed_at,'Verify the source account, age and actual outcome independently.',false,':'+item.id);
      }
    }
  }
  for(const r of book.Imports||[])if(r.enabled==='yes'&&!list.some(j=>j.job_id===r.job_id))
    throw Error('An enabled import has no active job. Correct or disable it.');
  out.Alerts.sort((a,b)=>Number(b.priority==='urgent')-Number(a.priority==='urgent')||a.finding_id.localeCompare(b.finding_id));
  out.Health=[{last_audit_utc:at,jobs_open:String(list.length),alerts_open:String(out.Alerts.length),
    items_verified:String(out.Findings.filter(r=>r.status==='verified').length),
    instructions:'Check the last successful audit time. Treat old results as unavailable after 30 minutes.'}];
  return out;
}
module.exports={audit};
