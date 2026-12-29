'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const now=()=>new Date().toISOString();
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2,minimumFractionDigits:0}).format(cents/100);
const tag=(type,title=type)=>'<span class="tag '+esc(type)+'">'+esc(title)+'</span>';
let lastBrief,data,selected,phase,local,pack=templates;
function message(e){
  $('error').hidden=!e;
  $('error').textContent=e?.message||'';
}
function tab(id){
  message();
  document.querySelectorAll('section').forEach(s=>s.hidden=s.id!==id);
  document.querySelectorAll('nav button').forEach(b=>{
    b.classList.toggle('active',b.dataset.tab===id);
    if(b.dataset.tab===id)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  window.scrollTo(0,0);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
function download(name,value){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function demo(step,prior){
  const complete=step===4;
  if(complete)step=2;
  const {now:at,cfg,snapshot}=example(),book=samples(at);
  const j=book.Jobs[0];
  const snap={...snapshot,stage:'draft',autoFinalizeAt:Date.parse(at)/1000+900,delivery:null};
  if(step===2&&prior?.cases[0].findings.some(f=>f.check==='fee'&&f.status==='verified')){
    const proof=prior.cases[0].findings.find(f=>f.check==='fee').evidence.split(' / ').slice(2).join(' / ');
    snap.fee={...snapshot.fee,cents:0,proof};
  }else if(step>=1)snap.fee=approveDemo(cfg,snapshot,at,step===3?'race':'fee').next.fee;
  if(step===2)snap.delivery=approveDemo(cfg,{...snapshot,fee:snap.fee},at,'send').next.delivery;
  book.Evidence[0].snapshot_json=JSON.stringify(snap);
  book.Imports=book.Imports.filter(i=>['basebase','connectai'].includes(i.source));
  book.Jobs.push({...j,job_id:'JOB-106',customer:'Nora Chen',owner:'Dispatch',event_id:'evt106',
    customer_email:'nora@example.com',fee_cents:'',invoice_id:'',fee_line_id:'',deadline:'',revision_token:'',
    promise:'Your service visit is confirmed for Friday, June 12.',source:'Service ticket • T-106'});
  book.Evidence.push({...book.Evidence[0],job_id:'JOB-106',snapshot_json:JSON.stringify({
    observedAt:at,visit:{id:'evt106',date:j.expected_date,proof:'Calendar event evt106 • confirmed June 12'}})});
  if(complete){
    const job=book.Jobs[1];
    job.invoice_id='in_105';
    book.Evidence.push({...book.Evidence[0],job_id:job.job_id,snapshot_json:JSON.stringify({
      observedAt:at,invoiceLinked:true,invoiceId:job.invoice_id})});
  }
  // Advance the fictional clock for each independent recheck.
  const stamp=new Date(Date.parse(at)+(complete?180000:step===2?120000:step?60000:0)).toISOString();
  if(prior)book.Findings=prior.cases.flatMap(c=>c.findings);
  const result=audit(book,at);
  for(const row of result.Findings)if(row.observed_at===at)row.observed_at=stamp;
  return report(book,result,stamp);
}
function change(step){
  phase=step;data=demo(step,data);$('filter').value='all';$('search').value='';render();
}
function openJob(index){
  $('filter').value='all';$('search').value='';selected=index;
  tab('inbox');render();
  if(index!==undefined){
    const h=$('case').querySelector('h2');
    h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
  }
}
$('restart').onclick=reset;
$('reviewAll').onclick=()=>openJob();
function caution(){
  if(!data||local){$('warning').hidden=$('caution').hidden=true;return}
  const age=Date.now()-Date.parse(data.at);
  const prefix=age>1800000||age<0?'Stale or future report. ':'';
  for(const id of ['warning','caution']){
    $(id).hidden=false;
    const text=prefix+'Snapshot only. Refresh the source records before acting. Sample jobs use a fixed clock.';
    if($(id).textContent!==text)$(id).textContent=text;
  }
}
setInterval(caution,30000);
document.addEventListener('visibilitychange',caution);
function showBrief(){
  const b=briefing(data),n=b.attention.length;
  const stamp=new Date(data.at).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',
    hour:'numeric',minute:'2-digit',timeZone:'UTC',timeZoneName:'short'});
  $('briefMode').textContent=(local?'Fictional demo':b.sample?'Sample report':'Imported report')+'  /  '+stamp;
  $('restart').textContent=local?'Reset demo':'Return to demo';
  caution();
  $('headline').textContent=b.summary;
  const details=[b.confirmed.length+' of '+b.checks+' checks verified'];
  if(b.problems)details.push(b.problems+' flagged');
  if(b.unknown)details.push(b.unknown+' unverified');
  if(b.watching.length)details.push(b.watching.length+' pending');
  if(b.omitted)details.push(b.omitted+(b.omitted===1?' sample job excluded':' sample jobs excluded'));
  $('subhead').textContent=details.join('  ·  ');
  const justVerified=b.confirmed.filter(r=>r.changed);
  $('wins').hidden=!justVerified.length;
  $('wins').textContent=(local&&phase===3?'The recheck confirmed the staff correction and prevented a duplicate adjustment. ':'')+
    'Newly verified since the previous scan · '+justVerified.slice(0,3).map(r=>r.customer+' — '+r.label).join(' / ')+
    (justVerified.length>3?' and '+(justVerified.length-3)+' more.':'.');
  $('gone').hidden=!b.removed;
  $('gone').innerHTML=b.removed+' '+(b.removed===1?'check is':'checks are')+' no longer listed. Review the previous scan before concluding that the issue is resolved. <button id="seeChanges">Compare scans →</button>';
  $('seeChanges').onclick=()=>tab('changes');
  $('priorityTitle').textContent=n?'Where to start':'Review status';
  $('expandJobs').hidden=n<=3;
  $('expandJobs').textContent='Show '+(n-3)+' more';
  $('expandJobs').setAttribute('aria-expanded','false');
  $('expandJobs').onclick=()=>{
    const more=$('expandJobs').getAttribute('aria-expanded')==='false';
    document.querySelectorAll('#priorities article').forEach((el,i)=>el.hidden=i>=3&&!more);
    $('expandJobs').setAttribute('aria-expanded',String(more));
    $('expandJobs').textContent=more?'Show top three':'Show '+(n-3)+' more';
  };
  $('priorities').innerHTML=b.attention.map((r,i)=>{
    const trial=local&&(r.index===0||phase===2&&r.index===1);
    const tryIt=trial?'<div class="practice"><span>Try a recheck</span><button id="recheck">'+
      (phase===0?'Simulate staff correction':phase===2?'Simulate invoice link':'Simulate sent record')+' →</button></div>':'';
    const meta=esc(r.customer)+' · '+esc(r.owner)+' · '+esc(r.id);
    return '<article '+(i>=3?'hidden':'')+' class="paper task"><div class="jobline">'+tag(r.urgent?'urgent':'review',r.urgent?'Urgent':'Review')+
      (r.ack?tag('','Acknowledged'):r.requested?tag('','Recheck requested'):'')+'<span>'+meta+'</span></div>'+
      '<h2>'+esc(r.title)+'</h2><p>'+esc(r.reason)+'</p>'+
      '<div class="advice">'+esc(r.next)+'</div>'+
      '<div class="actions"><button class="'+(i===0?'primary':'')+'" data-job="'+r.index+'">Review '+r.open+' '+(r.open===1?'check':'checks')+' →</button>'+
      '<button data-draft="'+i+'" aria-expanded="false" aria-controls="draft'+i+'">Team note</button></div>'+
      '<div hidden class="draft" id="draft'+i+'"><label>Internal draft · Nothing sent<textarea aria-label="Internal note for '+esc(r.id)+'">'+esc(r.note)+'</textarea></label><button data-copy="'+i+'">Copy note</button> <span role="status"></span></div>'+
      tryIt+'</article>';
  }).join('')||'<div class="paper quiet">'+(!b.checks?'No records available. Open a report to begin.':b.removed?'Review missing checks in Changes.':b.watching.length?'Pending checks appear below the verified records.':'No open items in this report.')+'</div>';
  if($('recheck'))$('recheck').onclick=()=>{
    change(phase===0?3:phase===2?4:2);
    $('headline').tabIndex=-1;$('headline').focus({preventScroll:true});window.scrollTo(0,0);
  };
  const checkrow=(r,ok)=>'<button class="checkrow" data-job="'+r.index+'"><span class="round">'+(ok?'✓':'◷')+'</span><span>'+
    '<b>'+esc(r.label)+(r.changed?' <em>Newly verified</em>':'')+'</b><span>'+esc(r.customer)+' · '+esc(r.id)+'</span>'+
    '<span>'+esc(r.detail)+'</span></span><span aria-hidden="true">›</span></button>';
  $('proved').innerHTML=b.confirmed.map(r=>checkrow(r,true)).join('')||'<p class="empty">No verified checks in this report.</p>';
  $('watching').innerHTML=b.watching.length?'<h3>Still pending</h3><div class="paper">'+b.watching.map(r=>checkrow(r,false)).join('')+'</div>':'';
  document.querySelectorAll('[data-job]').forEach(el=>el.onclick=()=>openJob(Number(el.dataset.job)));
  document.querySelectorAll('[data-draft]').forEach(el=>el.onclick=()=>{
    const draft=$('draft'+el.dataset.draft);draft.hidden=!draft.hidden;
    el.setAttribute('aria-expanded',String(!draft.hidden));
    if(!draft.hidden)draft.querySelector('textarea').focus();
  });
  document.querySelectorAll('[data-copy]').forEach(el=>el.onclick=async()=>{
    const area=$('draft'+el.dataset.copy).querySelector('textarea');
    try{await navigator.clipboard.writeText(area.value);el.nextElementSibling.textContent='Copied.'}
    catch{area.focus();area.select();el.nextElementSibling.textContent='Note selected. Use Copy.'}
  });
}
function reset(){
  local=true;phase=0;selected=0;data=demo(0);
  $('search').value='';$('filter').value='all';tab('brief');render();
}
const openItems=c=>c.findings.filter(f=>f.status!=='verified');
const urgent=c=>c.findings.some(f=>f.priority==='urgent');
const state=c=>urgent(c)?'urgent':openItems(c).length?'review':'clear';
const titles={visit:['Appointment date','Google Calendar'],fee:['Fee waiver','Stripe'],delivery:['Revised invoice sent','Gmail'],finalization:['Automatic finalization','Billing schedule'],unbilled:['Invoice created','Billing'],external:['Imported concern','External evidence']};
function render(){
  renderChanges();
  if(lastBrief!==data){showBrief();lastBrief=data}
  const cases=data.cases,all=cases.flatMap(c=>c.findings);
  $('mode').textContent=(local?'Simulation • Fictional records':'Imported snapshot')+'   /   '+new Date(data.at).toISOString().slice(0,16).replace('T',' ')+' UTC';
  $('reset').textContent=local?'Reset demo':'Return to demo';
  $('stats').innerHTML=[
    [cases.filter(urgent).length,'Urgent cases'],[all.filter(f=>f.status==='unknown').length,'Unverified checks'],
    [money(cases.reduce((s,c)=>s+c.exposure,0)),'Disputed waivers'],[all.filter(f=>f.status==='verified').length+' / '+all.length,'Checks verified']
  ].map(([v,l])=>'<div class="metric"><b>'+esc(v)+'</b><span>'+l+'</span></div>').join('');
  const match=$('search').value.trim().toLowerCase(),filter=$('filter').value;
  const ids=cases.map((_,i)=>i).filter(i=>{
    const c=cases[i];
    return (filter==='all'||filter===state(c)||filter==='open'&&openItems(c).length)&&JSON.stringify(c).toLowerCase().includes(match);
  }).sort((a,b)=>['urgent','review','clear'].indexOf(state(cases[a]))-['urgent','review','clear'].indexOf(state(cases[b])));
  if(!ids.includes(selected))selected=ids[0];
  $('list').innerHTML=ids.map(i=>{
    const c=cases[i];
    return '<button class="job '+(i===selected?'selected':'')+'" data-index="'+i+'" aria-pressed="'+(i===selected)+'"><div class="name"><strong>'+esc(c.customer)+'</strong>'+tag(state(c))+'</div><p>'+esc(c.id)+' · '+esc(c.owner)+' · '+openItems(c).length+' open</p></button>';
  }).join('')||'<p class="empty">No matching cases</p>';
  document.querySelectorAll('.job').forEach(b=>b.onclick=()=>{selected=Number(b.dataset.index);render()});
  const c=cases[selected];
  if(!c){$('case').innerHTML='<p>Change the search or filter to see another case.</p>';return}
  const trial=local&&selected===0&&phase!==4;
  const checks=c.findings.map(f=>{
    const [title,system]=titles[f.check];
    const status=f.status==='unknown'?'Unverified':f.status[0].toUpperCase()+f.status.slice(1);
    return '<details '+(f.check==='fee'&&f.status==='mismatch'?'open':'')+'><summary><span class="summary"><span><b>'+title+'</b><span class="system">'+system+'</span></span>'+tag(f.status,status)+'</span></summary>'+
      '<p>'+esc(f.detail)+'</p><p><b>Evidence</b> · '+esc(f.evidence)+'</p><p>'+esc(f.observed_at||'Time unavailable')+' · '+esc(f.finding_id)+' · '+esc(f.revision)+'</p>'+
      (f.next?'<p>'+esc(f.next)+' · Review status '+esc(f.review)+'</p>':'')+'</details>';
  }).join('');
  const next=openItems(c).sort((a,b)=>Number(b.priority==='urgent')-Number(a.priority==='urgent'))[0];
  let advice=next?.next||'Review the supporting record before acting.';
  if(trial&&phase===0)advice='The draft still includes $150 and is scheduled to finalize in 15 minutes. Ask billing to hold it, verify the waiver, then check the outbox.';
  if(trial&&[1,3].includes(phase))advice=(phase===3?'The recheck confirmed the staff correction and prevented a duplicate adjustment. ':'The fee is now $0. ')+ 'Dispatch remains unverified until a matching sent record is available.';
  const actions=trial&&phase!==2?'<div class="actions"><button class="primary" id="simulate">'+(phase===0?'Simulate waiver':'Simulate sent record')+' →</button>'+(phase===0?'<button id="race">Simulate staff correction</button>':'')+'</div>':'';
  $('case').innerHTML='<div class="name"><h2>'+esc(c.customer)+'</h2><small>'+esc(c.id)+' · '+esc(c.mode)+' · '+esc(c.owner)+'</small></div><blockquote>“'+esc(c.promise)+'”</blockquote><p class="source">'+esc(c.source)+'</p>'+
    '<h3>Evidence checks</h3>'+checks+(next?'<div class="callout"><b>Next step</b><p>'+esc(advice)+'</p>'+actions+'</div>':'<div class="done">All listed checks verified for this snapshot.'+(trial?' Simulation complete. No customer contact.':'')+'</div>')+
    (c.memory.length?'<details><summary>Related records ('+c.memory.length+')</summary>'+c.memory.map(m=>'<p><b>'+esc(m.source)+'</b> · '+esc(m.detail)+' · '+esc(m.evidence)+'</p>').join('')+'</details>':'');

  if($('simulate'))$('simulate').onclick=()=>change(phase===0?1:2);
  if($('race'))$('race').onclick=()=>change(3);
}
const eventLabels={added:'First seen',absent:'No longer listed',uncertain:'Evidence uncertain',verified:'New verification',
  reopened:'Reopened',updated:'Updated',replaced:'Terms changed'};
function renderChanges(){
  const events=data.events||[];
  $('comparison').textContent=(local?'Fictional records. ':'Imported scan. ')+
    'Only a later observation on the same terms counts as new verification. A missing check needs separate review.';
  $('events').innerHTML=events.map(e=>{
    const kind=['absent','uncertain','reopened'].includes(e.kind)?'review':e.kind==='verified'?'clear':'';
    return '<details><summary><span class="summary"><span><b>'+esc(e.customer)+' · '+esc(e.id)+'</b><span class="system">'+
      esc(e.from||'—')+' → '+esc(e.to||'—')+' · '+esc(e.owner)+'</span></span>'+tag(kind,eventLabels[e.kind])+
      '</span></summary><p>Previous · '+esc(e.priorAt)+' · '+esc(e.before||'No record')+'</p><p>Current · '+
      esc(e.observedAt)+' · '+esc(e.after||'No record')+'</p></details>';
  }).join('')||'<p>No changes recorded in this scan.</p>';
}
function validate(raw){
  const r=Array.isArray(raw)&&raw.length===1?raw[0]:raw;
  const fail=()=>{throw Error('Open one JSON report from 08 Watch or this dashboard.')};
  if(r?.format!=='3rd-eye/1'||typeof r.at!=='string'||!Number.isFinite(Date.parse(r.at))||!Array.isArray(r.cases)||r.cases.length>50)fail();
  const strings=(o,keys)=>keys.split(' ').every(k=>typeof o?.[k]==='string');
  if(r.events!==undefined&&(!Array.isArray(r.events)||r.events.some(e=>!strings(e,'kind customer id owner from to priorAt before observedAt after')||!Object.hasOwn(eventLabels,e.kind))))fail();
  for(const c of r.cases){
    if(!strings(c,'customer owner id promise source mode')||!Number.isSafeInteger(c.exposure)||c.exposure<0||
       !Array.isArray(c.findings)||!c.findings.length||!Array.isArray(c.memory)||!['live','sample'].includes(c.mode))fail();
    for(const f of c.findings)if(!strings(f,'check status evidence detail next priority review revision finding_id observed_at')||
      !Object.hasOwn(titles,f.check)||!['unknown','pending','verified','overdue','mismatch'].includes(f.status))fail();
    for(const m of c.memory)if(!strings(m,'source detail evidence'))fail();
  }
  return r;
}
$('search').oninput=$('filter').onchange=render;
$('reset').onclick=reset;
$('save').onclick=()=>download('3rd-eye-report.json',data);
$('open').onclick=()=>$('upload').click();
$('upload').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>8*1024*1024)throw Error('Report exceeds 8 MiB.');
    const incoming=validate(JSON.parse(await file.text()));
    briefing(incoming);
    data=incoming;local=false;selected=0;$('filter').value='all';$('search').value='';tab('brief');render();
  }catch(err){message(err)}finally{e.target.value=''}
};
function run(){
  try{
    const r=evaluate(JSON.parse($('payload').value),now());
    $('result').innerHTML=tag(r.route)+'<pre>'+esc(JSON.stringify(r,null,2))+'</pre>';
  }catch(err){$('result').textContent=err.message}
}
$('fresh').onclick=()=>{$('payload').value=JSON.stringify(scenario(now()),null,2);run()};
$('run').onclick=run;
$('apply').onclick=()=>{
  try{
    pack=connect(templates,$('url').value);message();$('configured').textContent='Workbook linked locally. Download each workflow you need below.';
  }catch(e){pack=templates;$('configured').textContent=e.message}
};
$('url').oninput=()=>{pack=templates;$('configured').textContent='Templates reset. Apply this URL before downloading.'};
const guide=[
  ['Capture promises automatically',[11]],
  ['Start without credentials',[10,0]],
  ['Set up a workbook and monitor it',[1,8,4,5,6,7]],
  ['Call from any existing workflow',[9]],
  ['Run separately instead of Watch',[2,3]]
];
const files=Object.keys(templates).sort();
$('workflowList').innerHTML=guide.map(([title,indexes])=>'<h3>'+title+'</h3>'+indexes.map(i=>'<div class="row"><div><b>'+esc(files[i].slice(0,-5).replace('-',' · '))+'</b><p>'+esc(templates[files[i]].name.split('|')[1])+'</p></div><button data-file="'+i+'">↓ JSON</button></div>').join('')).join('');
document.querySelectorAll('[data-file]').forEach(b=>b.onclick=()=>{const file=files[b.dataset.file];download(file,pack[file])});
$('fresh').click();reset();
