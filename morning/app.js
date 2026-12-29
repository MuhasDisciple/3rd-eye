'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const livePage=location.protocol==='http:'&&location.hostname==='127.0.0.1'&&location.pathname==='/morning';
const date=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
let mode=livePage?'workspace':'demo',step=0,current=null,brief=null,busy=false,draftRevision=null,seq=0;
const stamp=()=>mode==='demo'?sample[step].at:new Date().toISOString();
function fail(msg){
  $('error').textContent=msg;$('error').hidden=!msg;
}
function update(){
  const time=stamp();
  brief=morning(current,time,ownerName);
  $('date').textContent=new Date(time).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})+'   /   Morning brief';
  document.body.classList.toggle('clear',brief.quiet);
  $('greeting').textContent=brief.headline;
  $('lead').textContent=brief.lead;
  $('origin').textContent=(mode==='demo'?'Fictional demo':mode==='workspace'?(current?.historyAvailable===false?'Private test · n8n offline':'Private workspace'):'Imported snapshot')+
    ' · '+(Number.isFinite(Date.parse(brief.checkedAt))?date(brief.checkedAt):'No source read');
  $('mode').textContent=mode==='demo'?(livePage?'Show workspace':'Reset demo'):'Try demo';
  $('back').hidden=!livePage;
  $('refresh').textContent=mode==='demo'?'Recheck demo ↻':mode==='workspace'?'Refresh brief ↻':'Open new scan';
  $('openCount').textContent=brief.items.length;
  $('doneCount').textContent=brief.covered.length;
  $('open').innerHTML=brief.items.map((i,n)=>{
    const badge=['Time sensitive','Review today','Needs confirmation'][i.rank]||'Review';
    const demo=mode==='demo'&&((step===0&&i.id==='JOB-104:fee')||(step===1&&i.id==='JOB-105:unbilled'));
    return '<article class="'+(i.rank===0?'hot':'')+'"><div class="bar"><span class="kind">'+badge+'</span><span class="meta">'+esc(i.owner)+'</span></div><h3>'+
      esc(i.title)+'</h3><p>'+esc(i.detail)+'</p><p class="next">'+esc(i.action)+'</p>'+
      (i.draft||demo?'<div class="actions">'+(i.draft?'<button class="primary" data-draft="'+n+'">Review draft →</button>':'')+
        (demo?'<button class="secondary" id="simulate">'+(step?'Pretend it’s linked':'Pretend it’s fixed')+'</button>':'')+'</div>':'')+
      '<details class="proof"><summary>View evidence</summary><p>'+esc(i.proof)+'</p></details></article>';
  }).join('')||'<article class="resolved"><span class="tick">✓</span><h3>'+(brief.quiet?'You’re caught up.':'No action due right now.')+'</h3><p>'+
    (brief.quiet?'The latest evidence confirms every listed check.':'I’ll keep pending items separate from confirmed ones.')+'</p></article>';
  $('done').innerHTML=brief.covered.map(c=>'<div class="done'+(c.newly?' new':'')+'"><span class="tick">✓</span><details><summary>'+esc(c.title)+(c.newly?' · just confirmed':'')+'</summary><p>'+esc(c.detail)+'</p><p>'+esc(c.proof)+'</p></details></div>').join('')||'<p>No checks verified in this scan.</p>';
  $('pending').hidden=!brief.waiting.length;
  $('pending').innerHTML='<h2>Still pending</h2>'+brief.waiting.map(i=>'<p><b>'+esc(i.title)+'</b> · '+esc(i.detail)+'</p>').join('');
  $('coverage').innerHTML='<small>What I checked</small>'+brief.notes.map(n=>'<p>'+esc(n)+'</p>').join('')+'<p>'+
    (mode==='demo'?'Two appointments, one fee waiver, the billing schedule and one completed job. All records are fictional.':
      mode==='workspace'?'Google read · '+(current.googleRead?date(current.googleRead):'Unavailable')+' · Stripe read · '+(current.stripeRead?date(current.stripeRead):'Unavailable'):'This brief uses only the cases in the selected file. Load a new report to check for changes.')+
    '</p><p>Drafts stay here until you copy them. Nothing is sent.</p>';
  if($('simulate'))$('simulate').onclick=()=>{step++;showDemo(false)};
  document.querySelectorAll('[data-draft]').forEach(b=>b.onclick=()=>{
    const entry=brief.items[Number(b.dataset.draft)];
    draftRevision=entry;$('copy').disabled=false;
    $('draftTitle').textContent=entry.owner+' · '+entry.title;
    $('context').textContent=mode==='demo'?'Fictional example. Check every detail before use.':entry.proof;
    $('draft').value=entry.draft;$('copyState').textContent='Draft only. Nothing sent.';
    $('dialog').showModal();
    if(self!==top)$('dialog').scrollIntoView({block:$('dialog').offsetHeight>screen.availHeight*.8?'start':'center'});
  });
  $('layout').hidden=false;$('save').disabled=false;
}
function showDemo(reset=true){
  seq++;mode='demo';if(reset)step=0;fail('');current=sample[step];update();
}
async function readWorkspace(){
  const response=await fetch('/snapshot',{headers:{'X-3rd-Eye':'workspace'},cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('No snapshot');
  return response.json();
}
async function workspace(){
  const request=++seq;
  mode='workspace';busy=true;$('refresh').disabled=true;
  try{
    const data=await readWorkspace();if(request!==seq)return;
    current=data;fail('');update();
  }catch{
    if(request!==seq)return;
    current=null;$('layout').hidden=true;$('save').disabled=true;$('lead').textContent='The workspace could not be checked.';
    $('origin').textContent='Disconnected';$('refresh').textContent='Try again';$('mode').textContent='Try demo';
    fail('No current results. Check Docker and n8n, then refresh.');
  }finally{busy=false;$('refresh').disabled=false}
}
$('mode').onclick=()=>mode==='demo'&&livePage?workspace():showDemo();
$('import').onclick=()=>$('upload').click();
$('upload').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>8*1024*1024)throw Error();
    const raw=JSON.parse(await file.text());
    const data=Array.isArray(raw)&&raw.length===1?raw[0]:raw;
    if(data?.format!=='3rd-eye/1'||!Array.isArray(data.cases)||!Number.isFinite(Date.parse(data.at)))throw Error();
    morning(data,new Date().toISOString(),ownerName);
    seq++;mode='report';current=data;fail('');update();
  }catch{fail('File not loaded. Choose a single Watch report under 8 MiB. The current view is unchanged.')}
  finally{e.target.value=''}
};
$('refresh').onclick=()=>{
  if(mode==='workspace')return workspace();
  if(mode==='report')return $('upload').click();
  update();fail('');
  $('origin').textContent+=' · Rechecked';
};
function draftValid(data){
  const check=morning(data,stamp(),ownerName).items.find(i=>i.id===draftRevision.id);
  if(check?.draft&&check.draft===draftRevision.draft&&check.proof===draftRevision.proof)return true;
  $('copy').disabled=true;
  $('copyState').textContent='The evidence or advice changed. Close this draft and review the latest brief.';
  return false;
}
$('dialog').onclose=()=>{draftRevision=null;recheck()};
$('copy').onclick=async()=>{
  const original=draftRevision;
  if(mode==='workspace'){
    $('copy').disabled=true;$('copyState').textContent='Checking the latest record…';
    let data;
    try{data=await readWorkspace()}catch{
      if(original===draftRevision){
        $('copyState').textContent='Could not refresh the workspace. Try again before copying.';
        $('copy').disabled=false;
      }
      return;
    }
    if(original!==draftRevision||!$('dialog').open)return;
    if(!draftValid(data))return;
    $('copy').disabled=false;
  }else if(!draftValid(current))return;
  try{
    await navigator.clipboard.writeText($('draft').value);$('copyState').textContent='Copied. Nothing sent.';
  }catch{$('draft').focus();$('draft').select();$('copyState').textContent='Selected. Use Copy to save the text.'}
};
$('save').onclick=()=>{
  if(!current)return;
  const b=morning(current,stamp(),ownerName);
  const lines=[b.headline,b.lead,$('origin').textContent,'',...b.items.flatMap(i=>[i.title,i.detail,i.action,i.proof,i.draft?'Unsent draft for '+i.owner+' — '+i.draft:'','']),
    'Verified',...b.covered.map(c=>c.title+' · '+c.proof),'','Pending',...b.waiting.map(i=>i.title),'',...b.notes];
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='Third-Eye-brief.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
};
function recheck(){
  if(busy||document.hidden||!$('intake').hidden)return;
  if($('dialog').open){draftValid(current);return}
  if(mode==='workspace')workspace();
  else if(mode==='report'&&current)update();
}
document.addEventListener('visibilitychange',recheck);
setInterval(recheck,60000);
if(livePage)workspace();else showDemo();
