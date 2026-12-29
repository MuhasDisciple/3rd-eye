// Add a promise. Reads local text and a local list. Saves and sends nothing.
let records=null,example=false,intakeRow=null,otherLines=[];
// When this page sits inside another one, its frame needs a moment to grow first.
const bring=(id,block)=>setTimeout(()=>$(id).scrollIntoView({block}),self===top?0:120);
const zone=()=>example?'America/New_York':Intl.DateTimeFormat().resolvedOptions().timeZone;
const nowFor=()=>example?sampleRecords.at:new Date().toISOString();
const dollars=c=>'$'+(c/100).toFixed(2).replace(/\.00$/,'');
const options=(rows,label)=>'<option value="">Choose…</option>'+rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(label(r))+'</option>').join('');
function clearResult(){
  intakeRow=null;$('result').hidden=true;$('intakeError').textContent='';$('rowState').textContent='';
}
function setRecords(data,isExample){
  records=data;example=isExample;$('step2').hidden=true;clearResult();
  $('visitEvent').innerHTML=options(data.events,e=>e.date+(e.time?' '+e.time:'')+' · '+e.title+(e.emails.length?' · '+e.emails.join(', '):' · no customer invited'));
  $('invoice').innerHTML=options(data.invoices,i=>(i.number||i.id)+' · '+(i.customer||i.email||'No name')+' · '+i.status);
  showLines();showGuests();
  $('recordState').textContent=(isExample?'Using a made-up calendar and invoices.':'Loaded '+data.events.length+' appointments and '+data.invoices.length+' invoices, read '+date(data.at)+'.')+
    (data.complete===true?'':' The list was cut short, so something may be missing.');
}
function showLines(){
  const bill=records?.invoices.find(i=>i.id===$('invoice').value);
  $('feeLine').innerHTML=options(bill?.lines||[],l=>l.description+' · '+dollars(l.cents));
}
function showGuests(){
  const event=records?.events.find(e=>e.id===$('visitEvent').value),many=event?.emails.length>1;
  $('guestLabel').hidden=!many;
  $('guest').innerHTML=many?options(event.emails.map(id=>({id})),e=>e.id):'';
}
function openIntake(){
  $('layout').hidden=true;$('intake').hidden=false;
  if(!records){
    $('recordState').textContent='First load the list made by the “List records for a new promise” workflow, or try the made-up example.';
    if(mode==='demo')useExample();
  }
  bring('intake','start');
}
function useExample(){
  setRecords(sampleRecords,true);
  $('said').value=sampleMessage.text;$('sentAt').value=sampleMessage.sent;$('who').value=sampleMessage.customer;
}
function sentMoment(){
  const [d,t]=$('sentAt').value.split('T');
  return zoned(d||'',(t||'').slice(0,5),zone());
}
$('addPromise').onclick=openIntake;
$('leave').onclick=()=>{$('intake').hidden=true;$('layout').hidden=!current;recheck()};
$('tryRecords').onclick=useExample;
$('loadRecords').onclick=()=>$('recordFile').click();
$('recordFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>8*1024*1024)throw Error();
    const raw=JSON.parse(await file.text()),data=Array.isArray(raw)&&raw.length===1?raw[0]:raw;
    const text=v=>typeof v==='string';
    if(data?.format!=='3rd-eye-records/1'||!Number.isFinite(Date.parse(data.at))||!Array.isArray(data.events)||!Array.isArray(data.invoices)||
      !data.events.every(x=>text(x.id)&&text(x.title)&&/^\d{4}-\d\d-\d\d$/.test(x.date)&&Array.isArray(x.emails)&&x.emails.every(text))||
      !data.invoices.every(x=>text(x.id)&&Array.isArray(x.lines)&&x.lines.every(l=>text(l.id)&&Number.isSafeInteger(l.cents))))throw Error();
    if(example){$('said').value=$('sentAt').value=$('who').value=''}
    setRecords(data,false);
  }catch{$('recordState').textContent='That file is not a 3rd Eye list. Nothing changed.'}
  finally{e.target.value=''}
};
$('visitEvent').onchange=showGuests;$('invoice').onchange=showLines;
// Any edit makes the earlier summary out of date.
for(const kind of ['input','change'])$('intake').addEventListener(kind,e=>{if(e.target.id!=='same')clearResult()});
for(const id of ['said','sentAt'])$(id).addEventListener('input',()=>{$('step2').hidden=true});
$('readIt').onclick=()=>{
  clearResult();
  const at=sentMoment();
  if(!records||!$('said').value.trim()||!at){
    $('recordState').textContent=!records?'Load your calendar and invoices first, or use the example.':'Paste the message and enter when you sent it.';
    bring('recordState','center');return;
  }
  const s=suggestTerms($('said').value,{sentAt:at,zone:zone()});
  // Wording rules cannot judge intent, so the owner ticks every promise.
  const show=(kind,v)=>{
    $(kind+'On').checked=false;
    $(kind+'Hint').innerHTML=v.on?v.quotes.map(q=>'<q>'+esc(q)+'</q>').join('<br>')+(v.doubts.length?'<br><b>Please check. '+esc(v.doubts.join(' '))+'</b>':''):'Not found in your message.';
  };
  show('visit',s.visit);show('fee',s.fee);show('send',s.send);
  $('visitDate').value=s.visit.date;$('feeAmount').value=s.fee.cents?String(s.fee.cents/100):'';
  $('zoneLabel').textContent='Time ('+zone().replace(/_/g,' ')+')';
  $('sendDate').value=s.send.date;$('sendTime').value=s.send.time;
  $('visitEvent').value='';$('invoice').value='';showLines();showGuests();
  otherLines=s.other;
  $('otherBox').innerHTML=s.other.length?'<b>3rd Eye will not watch this part:</b><br>'+s.other.map(esc).join('<br>'):'';
  $('step2').hidden=false;bring('step2','start');
};
$('checkIt').onclick=()=>{
  clearResult();
  const amount=/^\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d{1,8})(?:\.(\d\d))?\s*$/.exec($('feeAmount').value);
  try{
    const at=sentMoment();if(!at)throw Error('Enter when you sent the message.');
    const id='J'+(example?'EXAMPLE':crypto.randomUUID().slice(0,8).toUpperCase());
    const job=buildJob({jobId:id,text:$('said').value,customer:$('who').value,owner:$('handler').value,sentAt:at,zone:zone(),now:nowFor(),
      email:$('guest').value,invoiceId:$('invoice').value,
      visit:{on:$('visitOn').checked,date:$('visitDate').value,eventId:$('visitEvent').value},
      fee:{on:$('feeOn').checked,cents:amount?Number(amount[1].replace(/,/g,''))*100+Number(amount[2]||0):null,lineId:$('feeLine').value},
      send:{on:$('sendOn').checked,date:$('sendDate').value,time:$('sendTime').value}},records);
    const skipped=[['visit','The visit date'],['fee','The waived charge'],['send','Sending the invoice']]
      .filter(([k])=>!$(k+'On').checked&&$(k+'Hint').querySelector('q')).map(([,t])=>t+' was in your message but is not ticked.').concat(otherLines);
    const list=a=>'<ul>'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
    $('resultBody').innerHTML=list(job.watched)+(job.warnings.length?'<p><b>Check first</b></p>'+list(job.warnings):'')+
      (skipped.length?'<p><b>Not watched</b></p>'+list(skipped):'')+
      (job.subject?'<p>When you send the new invoice, use this subject so 3rd Eye can recognize it:<br><b>'+esc(job.subject)+'</b></p>':'')+
      '<p>Only the promises in the first list are watched. Read your message once more before you copy.</p><p>'+(example?'This is the made-up example. Do not paste it into a real workbook.':'Paste this into the first empty row of the Jobs tab. Watching starts at the next scan, not now.')+'</p>';
    $('same').checked=false;$('copyRow').disabled=true;$('sameText').textContent='Yes, '+job.row.customer+' is '+job.email+'.';
    intakeRow=job;$('result').hidden=false;bring('result','center');
  }catch(e){$('intakeError').textContent=e.message.replace(/^J[\w-]+ • /,'')}
};
$('same').onchange=()=>{$('copyRow').disabled=!$('same').checked};
$('copyRow').onclick=async()=>{
  if(!intakeRow||!$('same').checked)return;
  try{await navigator.clipboard.writeText(intakeRow.tsv);$('rowState').textContent='Copied. Nothing is being watched until you paste it into the workbook.'}
  catch{$('rowState').textContent='Your browser blocked copying. Allow clipboard access and try again.'}
};
