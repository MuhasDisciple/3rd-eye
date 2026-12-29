'use strict';

// Runs unchanged in the offline brief, the local workspace and the Watch Code node.
function morning(input, at, firstName='') {
  const now=Date.parse(at);
  const clean=v=>String(v??'').replace(/[\x00-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g,' ').trim().slice(0,600);
  const age=t=>now-Date.parse(t);
  const fresh=t=>Number.isFinite(age(t)) && age(t)>=0 && age(t)<=1800000;
  const sourceAt=input?.at;
  const headline=firstName?'Good morning, '+clean(firstName).slice(0,48)+'.':'Good morning.';
  const items=[],covered=[],waiting=[],notes=[];
  const finish=()=>{
    items.sort((a,b)=>a.rank-b.rank||a.deadline-b.deadline||a.id.localeCompare(b.id));
    const quiet=!items.length&&!waiting.length&&covered.length>0;
    const late=covered.filter(c=>c.late).length;
    const lead=quiet?late?'Nothing is still open. '+(late===1?'One promise was':late+' promises were')+' kept late.':
      'Nothing needs your attention. All '+covered.length+' checks in this brief passed.':
      items.length?items.length===1?'One thing needs your attention.':(items.length===2?'Two':items.length)+' things need your attention.':
      waiting.length?'Nothing is overdue. Some checks are still pending.':'I don’t have enough evidence to give you an all-clear.';
    return {headline,lead,quiet,checkedAt:sourceAt,items,covered,waiting,notes,send:false};
  };
  function task(id,rank,title,detail,owner,action,proof,draft='',deadline=Number.MAX_SAFE_INTEGER){
    items.push({id:clean(id),rank,title:clean(title),detail:clean(detail),owner:clean(owner),action:clean(action),
      proof:clean(proof),draft:clean(draft),deadline});
  }
  const gap=(id,title,why,owner='Operations')=>task(id,2,title,why,owner,'Refresh the source and compare the record again.','No fresh verification.');
  if(!fresh(sourceAt)){
    gap('scan','A fresh scan is needed','The report is missing, more than 30 minutes old or dated in the future.');
    return finish();
  }
  const money=v=>'$'+(v/100).toFixed(2).replace(/\.00$/,'');
  if(input.format==='3rd-eye/1'){
    if(!Array.isArray(input.cases)||input.cases.length>50)throw Error('Invalid case list.');
    const live=input.cases.some(c=>c?.mode==='live');
    if(input.cases.some(c=>!['live','sample'].includes(c?.mode)))throw Error('Unknown case mode.');
    if(live&&input.cases.some(c=>c.mode==='sample'))notes.push('Sample jobs excluded from the live brief.');
    const seen=new Set();
    for(const c of input.cases){
      if(live&&c.mode!=='live')continue;
      if(typeof c.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(c.id)||!Array.isArray(c.findings)||seen.has(c.id))throw Error('Invalid or duplicate case.');
      seen.add(c.id);
      const job=clean(c.id),name=clean(c.customer),owner=clean(c.owner)||'Operations';
      const heading=job+' · '+name;
      if(!c.findings.length)gap(job,'No findings for '+name,'Check the source data for '+job+'.',owner);
      const seenChecks=new Set();
      const timer=c.findings.find(f=>f.check==='finalization');
      const fee=c.findings.find(f=>f.check==='fee');
      const known=f=>f&&clean(f.evidence)&&fresh(f.observed_at);
      for(const f of c.findings){
        if(typeof f?.finding_id!=='string'||!['visit','fee','delivery','unbilled','finalization','external'].includes(f.check)||!String(f.finding_id).startsWith(job+':')||seenChecks.has(f.finding_id)||
          !['verified','pending','overdue','unknown','mismatch'].includes(f.status))throw Error('Ambiguous finding.');
        seenChecks.add(f.finding_id);
        const id=f.finding_id,proof=heading+' · '+clean(f.evidence)+' · '+clean(f.observed_at);
        const label={fee:'Fee waiver',delivery:'Revised invoice',visit:'Appointment',unbilled:'Invoice link',external:'Imported record',finalization:'Billing schedule'}[f.check]||'Record';
        const title=label+' · '+name;
        if(f.check==='finalization'&&fee?.status==='mismatch'&&known(fee))continue;
        // With no invoice ID, Watch records the completion time here. It can
        // cross the billing window while a recent report is still open.
        if(f.check==='unbilled'&&['pending','overdue'].includes(f.status)&&clean(f.evidence)&&Date.parse(f.observed_at)<=now-86400000){
          task(id,1,'A finished job has no linked invoice',name+' · The work was done at least 24 hours ago. The last check found no invoice linked to it.',
            owner,'Check whether it was billed another way before you make a new invoice.',proof,
            'Billing, could you check '+job+' for an existing, bundled or exempt invoice? Please link the record or confirm the next step. Avoid creating a duplicate.');
          continue;
        }
        if(f.status==='pending'&&(!clean(f.evidence)||!Number.isFinite(Date.parse(f.observed_at))||Date.parse(f.observed_at)>now||
          (f.check!=='unbilled'&&!known(f)))){
          gap(id,title+' needs confirmation','The pending check has no usable timestamp or evidence.',owner);continue;
        }
        if(f.status==='pending'){
          waiting.push({id,title,proof,detail:clean(f.detail)});continue;
        }
        if(!known(f)||f.status==='unknown'){
          task(id,f.priority==='urgent'?1:2,title+' needs confirmation',known(f)?f.detail:'The source record is unavailable or stale.',owner,
            known(f)?f.next||'Recheck the source.':'Refresh the source before acting.',proof);continue;
        }
        if(f.status==='verified'){
          const newly=input.events?.some?.(e=>e.id===id&&e.kind==='verified'&&e.to==='verified');
          const late=f.check==='delivery'&&/ after the deadline\./.test(String(f.detail));
          covered.push({id,title:late?title+' · sent late':title,proof,detail:clean(f.detail),newly:!!newly,late});continue;
        }
        if(f.check==='fee'&&f.status==='mismatch'){
          const cents=String(f.detail).match(/\$([0-9]+(?:\.\d{2})?) remains/);
          const charge=cents?money(Math.round(Number(cents[1])*100)):'A charge';
          const iso=String(timer?.detail||'').match(/Scheduled (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)/)?.[1];
          const due=known(timer)?Date.parse(iso):NaN;
          const minutes=Math.ceil((due-now)/60000);
          const past=Number.isFinite(due)&&due<=now;
          const draft=String(f.detail).startsWith('Draft invoice risk.');
          const prompt=past?'The scheduled time has passed. Recheck the invoice status before making a change.':
            Number.isFinite(due)?'The invoice becomes final in '+minutes+' minute'+(minutes===1?'':'s')+'.':
            'The billing schedule needs confirmation.';
          const action=draft&&!past?'Ask billing to pause it and take the fee off. 3rd Eye hasn’t changed anything.':
            'Check the current invoice status with billing before making any adjustment.';
          const text='Billing, please check '+job+'. '+(cents?'We waived the '+charge+', but it is':'We waived a charge, but it is')+' still on the invoice. '+
            (draft&&!past?'If the invoice is still a draft, please pause it and take the charge off. ':'Please check whether the invoice has already gone out. ')+
            'Check first that nobody has already corrected it, then send me the invoice number and the new total.';
          task(id,past||minutes<=30?0:1,(cents?'The '+charge:charge)+' you waived is still on the invoice',name+' · '+prompt,owner,action,
            proof+(known(timer)?' · '+timer.detail:''),text,Number.isFinite(due)?due:Number.MAX_SAFE_INTEGER);
          continue;
        }
        task(id,f.priority==='urgent'?1:2,title,f.detail,owner,f.next||'Check the source and confirm the result.',proof,
          f.check==='visit'?'Dispatch, please compare the current date for '+job+' with the approved appointment. Confirm the date before sending a reminder.':'');
      }
    }
    for(const e of input.events||[]){
      if(e?.kind!=='absent'||e.id?.endsWith(':finalization')&&covered.some(x=>x.id===e.job+':fee'))continue;
      if(live&&!String(e.before||'').includes('/ live /'))continue;
      gap('missing-'+e.id,'A previous check is no longer listed',clean(e.id)+' disappeared from this scan. Confirm whether its scope changed.');
    }
    if(!seen.size)gap('empty','No active jobs were checked','Confirm job selection and workbook access.');
  }else if(input.decision?.results){
    const rules=input.decision.results;
    const titles={appointment:'Private appointment confirmed',sent:'Gmail sent record found',selfInbox:'Test email reached your inbox',waiver:'Test installation fee is $0',autoAdvance:'Automatic advancement is off'};
    const labels={appointment:'Calendar appointment',sent:'Sent record',selfInbox:'Inbox placement',waiver:'Stripe test fee',autoAdvance:'Draft schedule'};
    for(const [key,title] of Object.entries(titles)){
      const hits=rules.filter(r=>r.key===key);
      const r=hits.length===1?hits[0]:null;
      if(!r||!fresh(r.observedAt)||!r.proofId||r.status==='unknown'||!(Date.parse(r.expiresAt)>now)){
        gap(key,labels[key]+' needs a fresh read',r?.reason||'Missing, expired or conflicting observations.');continue;
      }
      const proof=clean(r.source)+' · '+clean(r.proofId)+' · '+clean(r.observedAt);
      if(r.status==='verified'&&r.actual!==undefined&&r.actual===r.expected){
        covered.push({id:key,title,proof,detail:clean(r.source)+' · '+clean(r.record),newly:false});continue;
      }
      task(key,1,labels[key]+' differs from the approved test',key==='waiver'&&Number.isSafeInteger(r.actual)?
        money(r.actual)+' is still on the Stripe test line.':'Review this record before proceeding.','Operations','Check the matching provider record.',proof);
    }
    if(!input.workflows?.length)gap('history','Workflow history is unavailable','I could verify only the provider records shown here. Reconnect n8n to check the workflows.');
    for(const w of input.workflows||[]){
      const id=clean(w.id),name=clean(w.name);
      if(['recovered','success'].includes(w.state))continue;
      if(w.state==='test failure'){notes.push(name+' recorded an expected test error. Review separately.');continue}
      const change=w.change&&['changed','older version'].includes(w.state)?clean(w.change):'';
      const detail=change||({'older version':'The last successful execution used an earlier version.',changed:'The workflow changed after it was linked.',
        attention:'The latest retained execution failed.',incomplete:'The latest execution did not finish successfully.',
        'no history':'No execution history was available.',missing:'The linked workflow is unavailable.'})[w.state]||'The last run could not be verified.';
      task(id,w.state==='attention'?1:2,name+' needs a check',detail,'Workflow owner',
        change?'Confirm the expected lookup fields. Test this version with two fictional customers before relying on it.':'Review the last run and test this version with fictional inputs.',name+' · Run '+clean(w.last?.id||'unavailable'),
        'Could you review '+name+'? '+detail+' Please test the current version with fictional records and report the execution ID.');
    }
    notes.push('This test covers the private appointment, email and Stripe draft. Customer jobs and unbilled work are outside its scope.');
  }else throw Error('Use a 3rd Eye Watch report or a connected workspace snapshot.');
  return finish();
}
module.exports={morning};
