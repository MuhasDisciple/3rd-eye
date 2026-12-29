'use strict';
const {configure,schema}=require('./book.cjs');

// These functions run unchanged in the offline page. Nothing here calls a model
// or a provider. Suggestions are only a starting point. The owner confirms them.

// Turn a wall-clock time in a named zone into UTC. Returns null for a time that
// happens twice or never happens because the clocks change.
function zoned(date,time,zone){
  const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(date),t=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if(!m||!t)return null;
  const wall=Date.UTC(+m[1],m[2]-1,+m[3],+t[1],+t[2]);
  if(new Date(wall).toISOString().slice(0,10)!==date)return null;
  const show=new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  const hits=[];
  for(let quarter=-56;quarter<=56;quarter++){
    const at=wall+quarter*900000,p=Object.fromEntries(show.formatToParts(at).map(x=>[x.type,x.value]));
    if(Date.UTC(+p.year,p.month-1,+p.day,+p.hour,+p.minute)===wall)hits.push(at);
  }
  return hits.length===1?new Date(hits[0]).toISOString():null;
}

// Read the calendar date in a zone at a moment.
function localDate(at,zone){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at)).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day;
}

// sentAt is when the customer got the message, never when it was pasted here.
function suggestTerms(text,{sentAt,zone}){
  const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const days=['sun','mon','tue','wed','thu','fri','sat'];
  const today=localDate(sentAt,zone);
  const plus=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
  const real=(y,m,d)=>{
    const s=y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'),t=Date.parse(s+'T00:00:00Z');
    return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?s:null;
  };
  // Returns every date mentioned. The caller refuses to choose between several.
  function dates(s){
    const out=[],doubts=[];let rest=s;
    const put=(d,year,weekday)=>{
      if(!d){doubts.push('That date does not exist.');return}
      if(!year&&d<today){const next=real(Number(d.slice(0,4))+1,Number(d.slice(5,7)),Number(d.slice(8)));if(next)d=next}
      if(weekday&&days[new Date(d+'T00:00:00Z').getUTCDay()]!==weekday.slice(0,3).toLowerCase())doubts.push('The weekday and the date do not match.');
      out.push(d);
    };
    const wd='(?:(sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?\\.?,?\\s+(?:the\\s+)?)?';
    const mon='(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
    rest=rest.replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g,(_,y,m,d)=>{put(real(+y,+m,+d),true);return ' '});
    rest=rest.replace(new RegExp('\\b'+wd+mon+'\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?','gi'),(_,w,m,d,y)=>{
      put(real(y?+y:+today.slice(0,4),months.indexOf(m.slice(0,3).toLowerCase())+1,+d),!!y,w);return ' '});
    rest=rest.replace(new RegExp('\\b'+wd+'(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d\\d))?\\b','gi'),(_,w,m,d,y)=>{
      put(real(y?(y.length===2?2000+ +y:+y):+today.slice(0,4),+m,+d),!!y,w);
      if(+m<=12&&+d<=12&&m!==d)doubts.push('Check the month and day order.');return ' '});
    rest=rest.replace(/\bday after tomorrow\b/gi,()=>{out.push(plus(2));return ' '});
    rest=rest.replace(/\btomorrow\b/gi,()=>{out.push(plus(1));return ' '});
    rest=rest.replace(/\b(?:today|tonight)\b/gi,()=>{out.push(today);return ' '});
    rest=rest.replace(/\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thurs?|fri|sat)\b/gi,(_,next,w)=>{
      const gap=(days.indexOf(w.slice(0,3).toLowerCase())-new Date(today+'T00:00:00Z').getUTCDay()+7)%7||7;
      if(gap===7)doubts.push('That weekday is also the day you sent the message.');
      if(next)doubts.push('“Next” can mean two different weeks.');
      out.push(plus(gap));return ' '});
    // Anything left over that could shift or widen the date means it was not fully understood.
    rest=rest.replace(/\b\d{1,2}(?::[0-5]\d)?\s*[ap]\.?m\b/gi,' ').replace(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g,' ').replace(/#\w+/g,' ');
    if(/\d|\b(?:after|before|from|following|last|previous|or|between|through|thru|until|next|week|weekend|month|days?|soon|asap)\b/i.test(rest))doubts.push('The timing may be a range or a different day.');
    return {list:[...new Set(out)],doubts};
  }
  function clock(s){
    const hits=[];
    s.replace(/\b(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\b\.?/gi,(_,h,m,x)=>{if(+h>=1&&+h<=12)hits.push(String(+h%12+(/p/i.test(x)?12:0)).padStart(2,'0')+':'+(m||'00'));return ''});
    s.replace(/\b(1[3-9]|2[0-3]):([0-5]\d)\b/g,(_,h,m)=>{hits.push(h+':'+m);return ''});
    if(/\bnoon\b/i.test(s))hits.push('12:00');
    return [...new Set(hits)];
  }
  const found={visit:[],fee:[],send:[]},other=[];
  const parts=String(text).replace(/\r/g,'').split(/\n+|(?<=[.!?])(?<!\b[ap]\.m\.)\s+(?=[A-Z"“‘'(]|I\b)/).map(s=>s.trim()).filter(Boolean);
  // A later sentence can take back an earlier one, so a correction anywhere is a doubt everywhere.
  const changed=/\b(?:actually|correction|instead|scratch that|never\s?mind|mistake\w*|disregard|ignore (?:that|my|the)|second thought|changed my mind|still (?:applies|apply|owed?|due|stands)|make (?:that|it) (?!up\b|right\b))/i.test(text);
  for(const quote of parts){
    // A doubt about any part of a sentence applies to all of it.
    const doubt=changed?['Another part of the message may change this.']:[];
    if(/\b(?:if|unless|once|when|until|assuming|provided|providing|subject to|pending|depending|depends|as long as|approv\w*|forgot|meant|tried|please|want|need|asked|might|maybe|perhaps|probably|possibly|hope|hoping|hopefully|try|trying|should|could|would|can)\b|\bmay\b(?!\s+\d)/.test(quote.toLowerCase()))doubt.push('This sounds conditional, so it may not be a firm promise.');
    if(/\b(?:no|not|never|no longer|cannot|unable|won['’]?t|can['’]?t|cancel(?:led|ed)?)\b|n['’]t\b/i.test(quote))doubt.push('This sentence says something is not happening.');
    if(/\?\s*$|^\s*(?:did|do|does|is|are|was|were|has|have)\s+(?:i|we|you|it|the|your|they)\b/i.test(quote))doubt.push('This is a question.');
    if(/\b(?:(?:you|he|she|they|who) (?:said|says|told|thought|asked|mentioned)|missed|wrong|by accident|i (?:saw|heard|see|hear|thought))\b/i.test(quote))doubt.push('This may be about something else that was said or done.');
    const ours=/\b(?:I|we)\b/i.test(quote),mine=[],rest=[];
    for(const clause of quote.split(/\s*;\s*|,?\s+(?:and|but|then|also|plus|&)\s+|,\s+(?=(?:I|we|you|your|will)\b)/i)){
      const add=(kind,v)=>{const item={quote,...v,doubts:[...doubt,...v.doubts]};mine.push(item);found[kind].push(item)};
      // Read each amount whole. An amount written in an unfamiliar way is a doubt, not a guess.
      const money=(clause.match(/\$\s?\d[\w.,]*/g)||[]).map(raw=>{
        const m=/^\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(raw.replace(/[.,]+$/,''));
        return m?Number(m[1].replace(/,/g,''))*100+Number((m[2]||'0').padEnd(2,'0')):null;
      });
      if(/\bwaiv(?:e|ed|ing)\b|\bno charge\b|\b(?:remov(?:e|ed|ing)|(?:tak(?:e|en|ing)|took)\s+(?:off|out)|drop(?:ped|ping)?)\b.*\b(?:fee|charge)\b|\bon the house\b/i.test(clause)){
        const list=[...new Set(money)];
        const why=[];
        if(list.length!==1)why.push(list.length?'More than one amount is mentioned.':'No amount is mentioned.');
        if(list.includes(null))why.push('The amount could not be read.');
        if(/\b(?:half|third|quarter|fraction|portion|some of|most of|part|partial\w*|up to|off|percent|down to|except\w*|besides|apart from|other than|everything but|all but|over|above)\b|%/i.test(clause))why.push('This may be only part of the charge.');
        if(/\b(?:fee|charge)\b.*\$/i.test(clause))why.push('The amount may belong to something else.');
        // The amount has to describe the charge itself, not an order or a balance.
        const near=/\b(?:waiv(?:e|ed|ing)|remov(?:e|ed|ing)|drop(?:ped|ping)?)\s+(?:(?:the|your|that|this|a|our)\s+)?\$\s?\d[\d.,]*\d?(?=\s*(?:$|[.!,;]|(?:for|on) (?:you|this one)\b|(?:(?!on\b|for\b|from\b|of\b|order\b|balance\b|bill\b|invoice\b)[\w-]+\s+){0,3}(?:fee|charge|cost)s?\b))/i.test(clause)||
          /\$\s?\d[\d.,]*\s+(?:(?!on\b|for\b|from\b|of\b|order\b|balance\b|bill\b|invoice\b)[\w-]+\s+){0,3}(?:fee|charge|cost)s?\b/i.test(clause);
        if(list.length===1&&!near)why.push('The amount may belong to something else.');
        if(dates(clause.replace(/\$\s?\d[\w.,]*/g,' ')).list.length)why.push('This sentence also mentions a date.');
        if(!ours&&!/^waived\b|\b(?:is|was|are|were|been|be|being)\s+(?:waived|removed|dropped)\b/i.test(clause))why.push('It is not clear that you made this promise.');
        add('fee',{cents:list.length===1?list[0]:null,doubts:why});continue;
      }
      if(/\b(?:send|sent|sending|email|emailing|forward)\b/i.test(clause)&&/\b(?:invoice|bill)\b/i.test(clause)){
        const d=dates(clause),t=clock(clause);
        add('send',{date:d.list.length===1?d.list[0]:'',time:t.length===1?t[0]:'',
          doubts:[...d.doubts,...(d.list.length>1?['More than one date is mentioned.']:d.list.length?[]:['No sending date is mentioned.']),
            ...(t.length===1?[]:['No single time is mentioned.']),
            ...(/\b(?:[ECMP][SD]?T|UTC|GMT)\b/.test(clause)||/[ap]\.?m\.?\s+[ecmp][sd]?t\b/i.test(clause)||/\b(?:eastern|central|mountain|pacific|(?:your|our|my|local) time)\b/i.test(clause)?['A time zone is mentioned. Enter the time in your own zone.']:[]),
            ...(ours?[]:['It is not clear that you made this promise.']),
            ...(/\b(?:sent|emailed|forwarded)\b/i.test(clause)?['This may already have happened.']:[]),
            // The invoice has to be the thing being sent.
            ...(/\b(?:send|sending|email|emailing|forward)\b(?:\s+(?!to\b|about\b|regarding\b|discuss\w*\b|on\b|re\b|when\b|after\b|before\b|with\b)[^\s]+){0,6}?\s+(?:invoice|bill)\b(?!['’]|\s+(?:question|detail|reminder|number|status|info|amount|total|link|copy))/i.test(clause)?[]:['This may not be about sending an invoice.'])]});continue;
      }
      if(/\b(?:visit|appointment|install(?:ation)?|service call|reschedul\w*|booked|scheduled|(?:come|stop|drop|swing) (?:out|by|over)|be there|see you|arriv\w+|moved (?:you|your|it))\b/i.test(clause)){
        const d=dates(clause);
        if(!d.list.length&&!d.doubts.length&&!/\b(?:visit|appointment|reschedul\w*|see you|be there|come|stop|drop|swing|booked)\b/i.test(clause)){rest.push(clause);continue}
        add('visit',{date:d.list.length===1?d.list[0]:'',
          doubts:[...d.doubts,...(d.list.length>1?['More than one date is mentioned.']:d.list.length?[]:['No date is mentioned.']),
            ...(/\b(?:about|call|text)\b/i.test(clause)?['This may be about a call, not the visit itself.']:[]),
            ...(/\b(?:visit|appointment|service call|see you|be there|(?:come|stop|drop|swing) (?:out|by|over)|(?:install(?:ation)?) (?:is|to|for|on)|(?:we|i)(?:['’]ll| will)? (?:arrive|install)|(?:moved|rescheduled|booked|scheduled) (?:you|us)|you(?:['’]re| are) (?:booked|scheduled|rescheduled))\b/i.test(clause)&&
              !/\b(?:refund|payment|deposit|parts?|order|delivery|deliver\w*|package|shipment|invoice|bill|quote|estimate|meeting|warranty|credit|pay|pick ?up)\b/i.test(clause)?[]:['This may not be about a visit.']),
            ...(/\b(?:was|were|came|yesterday|last)\b(?!\s+(?:moved|rescheduled|booked|scheduled|changed|set|pushed|bumped))/i.test(clause)?['This may already have happened.']:[])]});continue;
      }
      rest.push(clause);
    }
    // Show the owner every part that is not watched, even inside a sentence that is.
    if(!mine.length)other.push(quote);
    else for(const r of rest.map(s=>s.trim()).filter(Boolean)){
      other.push(r);
      if(/\d/.test(r))for(const item of mine)item.doubts.push('Part of this sentence was not understood.');
    }
  }
  // Several mentions of the same kind can contradict each other. Prefill nothing.
  const pick=(kind,empty)=>{
    const all=found[kind];
    if(!all.length)return {on:false,sure:false,quotes:[],doubts:[],...empty};
    const doubts=[...new Set(all.flatMap(a=>a.doubts))];
    if(all.length>1)doubts.push('This is mentioned more than once. Check which one is final.');
    const sure=!doubts.length,{quote,doubts:_,...value}=all[0];
    return {on:true,sure,quotes:[...new Set(all.map(a=>a.quote))],doubts,...empty,...(all.length===1?value:{})};
  };
  return {visit:pick('visit',{date:''}),fee:pick('fee',{cents:null}),send:pick('send',{date:'',time:''}),other};
}

// Build one Jobs row from confirmed choices. The promise always comes from the
// owner. A provider record is only ever used to identify what to compare.
function buildJob(form,records){
  const stop=m=>{throw Error(m)};
  const flat=v=>String(v??'').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g,' ').trim();
  const lower=v=>String(v||'').trim().toLowerCase();
  const {visit,fee,send,zone,sentAt}=form;
  if(records?.format!=='3rd-eye-records/1'||!Array.isArray(records.events)||!Array.isArray(records.invoices))stop('Load your calendar and invoice list first.');
  if(!visit?.on&&!fee?.on&&!send?.on)stop('Choose at least one promise to watch.');
  if(!/^J[A-Z0-9-]{3,40}$/.test(form.jobId||''))stop('This promise needs a job number.');
  if(!Number.isFinite(Date.parse(sentAt))||Date.parse(sentAt)>Date.parse(form.now))stop('Enter when you sent the message. It cannot be in the future.');
  const row=Object.fromEntries(schema().Jobs.map(k=>[k,'']));
  const watched=[],warnings=[];
  const one=(list,id,what)=>{const hits=list.filter(x=>x.id===id);if(hits.length!==1)stop('Choose the '+what+' from the list.');return hits[0]};
  const money=c=>'$'+(c/100).toFixed(2).replace(/\.00$/,'');
  const day=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'});
  let invoice=null,email='';
  if(fee?.on||send?.on){
    invoice=one(records.invoices,form.invoiceId,'invoice');
    email=lower(invoice.email);
    if(form.email&&lower(form.email)!==email)stop('The guest you chose is not the customer on that invoice.');
    if(!email)stop('That invoice has no customer email, so it cannot be matched safely.');
    row.invoice_id=invoice.id;
  }
  if(visit?.on){
    const event=one(records.events,visit.eventId,'appointment');
    if(!/^\d{4}-\d\d-\d\d$/.test(visit.date||''))stop('Enter the date you promised.');
    const guests=event.emails.map(lower);
    if(!guests.length)stop('That appointment has no customer invited, so 3rd Eye cannot tell whose it is. Add the customer as a guest in your calendar, then load a new list.');
    if(email&&!guests.includes(email))stop('The appointment and the invoice belong to different customers.');
    if(!email){
      if(guests.length>1&&!guests.includes(lower(form.email)))stop('That appointment has several guests. Choose the customer.');
      email=guests.length===1?guests[0]:lower(form.email);
    }
    if(visit.date<localDate(sentAt,zone))warnings.push('The promised visit is before the day you sent the message. Check the year.');
    if(event.date!==visit.date)warnings.push('Your calendar currently shows '+day(event.date)+', not '+day(visit.date)+'. 3rd Eye will flag this until it is fixed.');
    Object.assign(row,{expected_date:visit.date,event_id:event.id});
    watched.push('The appointment “'+flat(event.title)+'” is on '+day(visit.date)+'.');
  }
  if(fee?.on){
    const line=one(invoice.lines,fee.lineId,'charge you waived');
    if(!Number.isSafeInteger(fee.cents)||fee.cents<=0)stop('Enter the amount you waived.');
    // A zero line cannot show which amount it used to be, so it proves nothing.
    if(line.cents===0)stop('That charge already shows $0, so 3rd Eye cannot tell it was the '+money(fee.cents)+' one. If it is, this waiver is done. Untick it.');
    if(line.cents!==fee.cents)stop('You promised to waive '+money(fee.cents)+', but that charge is '+money(line.cents)+'. Choose the right charge or correct the amount.');
    Object.assign(row,{fee_cents:String(fee.cents),fee_line_id:line.id});
    watched.push('“'+flat(line.description)+'” on invoice '+flat(invoice.number||invoice.id)+' drops from '+money(fee.cents)+' to $0.');
  }
  let subject='';
  if(send?.on){
    const due=zoned(send.date,send.time,zone);
    if(!due)stop('Enter a clear sending date and time. Times skipped or repeated when the clocks change cannot be used.');
    if(Date.parse(due)<=Date.parse(sentAt))stop('The sending deadline must be after the message was sent.');
    const token='REV-'+form.jobId;
    Object.assign(row,{deadline:due,revision_token:token});
    subject='Revised invoice '+invoice.id+' '+token;
    if(Date.parse(due)<Date.parse(form.now))warnings.push('That deadline has already passed.');
    watched.push('A revised invoice is sent to '+email+' by '+new Date(due).toLocaleString('en-US',{timeZone:zone,weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})+'.');
  }
  Object.assign(row,{job_id:form.jobId,mode:'live',customer:flat(form.customer).slice(0,200),owner:flat(form.owner).slice(0,80)||'Operations',terms_revision:'1',
    promise:flat(form.text).slice(0,1500),source:'Message sent '+new Date(sentAt).toISOString(),customer_email:email,promised_at:new Date(sentAt).toISOString()});
  if(!row.customer)stop('Enter the customer’s name.');
  if(!row.promise)stop('Paste the message you sent.');
  if(invoice?.customer&&lower(invoice.customer)!==lower(row.customer))warnings.push('That invoice is for '+flat(invoice.customer)+'. You entered '+row.customer+'.');
  configure(row);
  // A leading apostrophe keeps Sheets from turning dates and long numbers into
  // its own formats, and from running text as a formula.
  const cell=v=>v&&(/^['=+@\-]/.test(v)||/^\d/.test(v)&&v!=='1')?"'"+v:v;
  const tsv=schema().Jobs.map(k=>cell(row[k])).join('\t');
  if(records.complete!==true)warnings.push('Your list was cut short, so a newer appointment or invoice may be missing from it.');
  return {row,tsv,watched,warnings,subject,email};
}
module.exports={zoned,localDate,suggestTerms,buildJob};
