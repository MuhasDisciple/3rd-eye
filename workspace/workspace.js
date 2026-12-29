'use strict';
const $=id=>document.getElementById(id);
const escapeText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tag=(v,cls='')=>'<span class="tag '+cls+'">'+escapeText(v)+'</span>';
const date=t=>t?new Date(t.includes('T')?t:t.replace(' ','T')+'Z').toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'}):'No read';
const names={appointment:'Calendar · Private appointment',sent:'Gmail · Sent record',selfInbox:'Gmail · Self-delivery',waiver:'Stripe · Fee waiver',autoAdvance:'Stripe · Auto-advance off'};
let data;
function historyRows(){
  const q=$('search').value.toLowerCase();
  if(data.historyAvailable===false){$('rows').innerHTML='<p>History unavailable. No workflow results were inferred.</p>';return}
  $('rows').innerHTML=data.workflows.filter(w=>[w.name,w.state].join(' ').toLowerCase().includes(q)).map(w=>
    '<div class="run"><a target="_blank" rel="noopener" href="http://localhost:5678/workflow/'+encodeURIComponent(w.id)+'">'+escapeText(w.name)+' ↗</a><span>'+escapeText(w.runs??'—')+' runs</span><span>'+escapeText(w.errors??'—')+' errors</span><span class="muted">'+date(w.last?.startedAt)+'</span>'+tag(w.state,['success','recovered'].includes(w.state)?'good':w.state==='attention'?'bad':'')+'</div>'
  ).join('')||'<p>No matching workflows</p>';
}
function showRuns(trial){
  const el=$('proof'),rounds=trial?.rounds;
  el.hidden=!rounds?.length;
  if(el.hidden)return;
  const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v/100);
  const ok=r=>r.route==='clear'&&r.newRead&&r.test&&r.draft&&r.attempts===0&&r.amount===0&&r.verified===5;
  const pass=rounds.filter(ok).length;
  const latest=rounds.at(-1);
  const line=r=>'<div class="reading"><span>'+date(r.at)+'</span><span>'+escapeText(r.verified)+' / 5</span><span>'+
    (Number.isSafeInteger(r.amount)?money(r.amount):'—')+'</span><span>'+(r.ms===null?'Offline':escapeText(r.ms)+' ms')+'</span>'+tag(ok(r)?'Verified':'Review',ok(r)?'good':'bad')+'</div>';
  el.innerHTML='<div class="line"><div><small>Stripe sandbox · Private test</small><h2>'+money(trial.proof.first)+' → '+money(trial.proof.second)+'</h2></div>'+
    '<p>Initial draft flagged '+date(trial.proof.before)+'<br>Waiver confirmed '+date(trial.proof.after)+'</p><div><small>Independent rechecks</small><h2>'+
    pass+' / '+rounds.length+' passed</h2></div><div><small>Last payment attempts</small><h2>'+escapeText(latest.attempts??'Unknown')+'</h2></div></div>'+
    '<details id="receipts"><summary>Evidence history · Last scan '+date(latest.at)+'</summary>'+
    '<div class="reading"><b>Local time</b><b>Checks</b><b>Draft</b><b>n8n</b><b>Outcome</b></div><div class="scroll">'+rounds.slice().reverse().map(line).join('')+'</div>'+
    '<p>Scans use Google observations and Stripe test reads. Offline means n8n did not run. Gaps over 30 minutes are listed in the local verification log. The five checks concern this test only. Workflow history appears separately.</p></details>';
}
function render(){
  const {totals:t,decision:d,workflows,trial}=data;
  $('caseLabel').textContent='Private test case · '+d.caseId;
  for(const name of ['desk','trial']){
    const el=$(name+'Link');
    el.hidden=!data.ids?.[name];
    if(!el.hidden)el.href='http://localhost:5678/workflow/'+encodeURIComponent(data.ids[name]);
  }
  const expanded=$('receipts')?.open,openReplay=$('trial').querySelector('details')?.open;
  showRuns(trial);
  if(expanded&&$('receipts'))$('receipts').open=true;
  $('sync').textContent=data.historyAvailable===false?'n8n offline · Provider snapshots only':'n8n · Read '+date(data.at);
  $('metrics').innerHTML=[[t.linked,'Linked workflows'],[t.retained,'Retained runs'],[t.successes,'Successful runs'],[t.errors,'Recorded errors']].map(([v,l])=>'<div><strong>'+escapeText(v??'—')+'</strong><span>'+l+'</span></div>').join('');
  $('route').innerHTML=tag(d.route==='clear'?'Checks passed':'Review required',d.route==='clear'?'good':'');
  $('evidence').innerHTML=d.results.map(r=>{
    const mismatch=r.status==='mismatch',ok=r.status==='verified';
    const info=r.key==='waiver'&&Number.isSafeInteger(r.actual)?'USD '+(r.actual/100).toFixed(2)+' remaining · '+date(r.observedAt):!data.stripeRead&&r.source==='Stripe'?(data.stripeUnavailableAt?'Stripe read failed. Rerun the check.':'No Stripe evidence'):ok?'Observed '+date(r.observedAt):r.reason||'Unexpected value';
    return '<div class="item"><div><b>'+escapeText(names[r.key]||r.key)+'</b><p>'+escapeText(info)+'</p></div>'+tag(ok?'Verified':mismatch?'Mismatch':'Unverified',ok?'good':mismatch?'bad':'')+'</div>';
  }).join('');
  $('note').textContent=(data.googleRead?'Google observed '+date(data.googleRead)+'. ':'Google evidence unavailable. ')+(data.stripeRead?'Stripe observed '+date(data.stripeRead)+'. ':'Stripe evidence unavailable. ')+'Evidence expires after 30 minutes. Inbox checks cover only self-addressed tests.';
  $('issues').innerHTML=workflows.filter(w=>!['success','recovered'].includes(w.state)).map(w=>{
    const reason={'test failure':'Marked as a test. Check the error handler before dismissing.', 'older version':'The last success used a different version. Retest this version.',attention:'The most recent execution failed.',changed:'The workflow has changed since linking.',missing:'The linked workflow is unavailable.',incomplete:'Check the unfinished or canceled run.','no history':'No retained run to inspect.'}[w.state];
    return '<div><b>'+escapeText(w.name)+'</b><p>'+escapeText(reason)+(w.change?' '+escapeText(w.change):'')+'</p></div>';
  }).join('')||(data.historyAvailable===false?'<p>n8n is offline. Linked workflows could not be checked.</p>':'<p>No current workflow warnings.</p>');
  $('trial').innerHTML=trial?'<div><b>Last recorded test · '+date(trial.at)+'</b><p>'+escapeText(trial.summary)+'</p></div>':'';
  const replay=trial?.replay;
  if(replay&&data.ids?.replay){
    const labels={"northTotal":"North total","northCount":"North orders","northAverage":"Average order","southTotal":"South total","validOrder":"Valid order ID","invalidRejected":"Invalid rejected","newAllowed":"New order accepted","duplicateSkipped":"Duplicate handling","pendingEnterprise":"Pending enterprise","fallback":"Missing customer","feedback":"Feedback record","severity":"Reported urgency"};
    const count=replay.checks.filter(c=>c.status==='verified').length;
    $('trial').insertAdjacentHTML('beforeend','<details><summary>'+count+' / '+replay.checks.length+' checks passed · View replay</summary><p>'+
      replay.comparedNodes+' nodes from '+replay.workflows.length+' linked workflows, with fictional inputs. '+date(replay.at)+'</p>'+
      replay.checks.map(c=>'<div class="item"><span>'+escapeText(labels[c.key]||c.key)+'</span><b>'+escapeText(c.actual)+'</b></div>').join('')+
      '<a target="_blank" rel="noopener" href="http://localhost:5678/workflow/'+encodeURIComponent(data.ids?.replay||'')+'">Inspect in n8n ↗</a></details>');
  }
  if(openReplay&&$('trial').querySelector('details'))$('trial').querySelector('details').open=true;
  historyRows();
}
async function update(){
  if($('refresh').disabled)return;
  $('refresh').disabled=true;
  try{
    const res=await fetch('/snapshot',{headers:{'X-3rd-Eye':'workspace'},cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error('Unavailable');
    data=await res.json();render();$('panel').hidden=false;$('error').hidden=true;
  }catch{
    $('sync').textContent='Read failed';$('panel').hidden=true;
    $('error').textContent='History unavailable. Confirm Docker and n8n are running, then refresh.';$('error').hidden=false;
  }finally{$('refresh').disabled=false}
}
$('refresh').onclick=update;$('search').oninput=historyRows;
document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
setInterval(()=>{if(!document.hidden)update()},60000);update();
