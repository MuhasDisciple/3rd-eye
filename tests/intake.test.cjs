'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {zoned,suggestTerms,buildJob}=require('../src/intake.cjs');
const {schema,configure,tables,binding}=require('../src/book.cjs');
const {requests,collect}=require('../src/sync.cjs');
const {audit}=require('../src/audit.cjs');
const {report}=require('../src/hub.cjs');
const {morning}=require('../src/morning.cjs');
const ctx={sentAt:'2026-06-09T15:00:00.000Z',zone:'America/New_York'};
const read=t=>suggestTerms(t,ctx);
const records={format:'3rd-eye-records/1',at:'2026-06-09T16:00:00.000Z',complete:true,
  events:[{id:'evt104',title:'Install · Rivera',date:'2026-06-12',time:'10:00',emails:['john@example.com']},
    {id:'evt200',title:'Other customer',date:'2026-06-12',time:'',emails:['sam@example.com']},{id:'evt300',title:'No guest',date:'2026-06-12',time:'',emails:[]}],
  invoices:[{id:'in_104',number:'A-104',customer:'John Rivera',email:'John@example.com',status:'draft',
    lines:[{id:'il_104',description:'Installation fee',cents:15000},{id:'il_105',description:'Travel fee',cents:7500}]}]};
const base=()=>({jobId:'JTEST1',customer:'John Rivera',owner:'Billing',text:'I waived it.',...ctx,now:'2026-06-09T16:00:00.000Z',invoiceId:'in_104',
  visit:{on:true,date:'2026-06-12',eventId:'evt104'},fee:{on:true,cents:15000,lineId:'il_104'},send:{on:true,date:'2026-06-10',time:'17:00'}});
test('A clear message fills in all three promises with exact quotes',()=>{
  const text='I moved your visit to Friday, June 12 and waived the $150 installation fee. I’ll send the revised invoice by 5 pm tomorrow. Thanks for your patience.';
  const r=read(text);
  assert.deepEqual([r.visit.date,r.fee.cents,r.send.date,r.send.time],['2026-06-12',15000,'2026-06-10','17:00']);
  assert.ok(r.visit.sure&&r.fee.sure&&r.send.sure);
  for(const k of ['visit','fee','send'])for(const q of r[k].quotes)assert.ok(text.includes(q));
  assert.deepEqual(r.other,['Thanks for your patience.']);
});
test('Doubtful wording is never marked sure',()=>{
  for(const t of ['If the technician is late, I’ll waive the $150 fee.','I didn’t waive the $150 fee.','I can waive the $150 fee.','Should I waive the $150 fee?',
    'I might waive the $150 fee.','I waived the $75 setup fee, $75 travel fee and $20 call fee, then waived the $10 fee.','I waived the fee.'])assert.equal(read(t).fee.sure,false,t);
  const fixed=read('I didn’t waive $150. I waived $50.');
  assert.equal(fixed.fee.sure,false);assert.equal(fixed.fee.cents,null);
  for(const t of ['I moved your visit from June 10 to June 12.','Your visit is next Friday.','Your visit is Monday, June 12.','Your visit is February 30.',
    'Your visit is 6/7.','I’ll come by next week.'])assert.equal(read(t).visit.sure,false,t);
  assert.equal(read('I’ll email the invoice tomorrow by 5.').send.sure,false);
});
test('Every wording Astra broke in review stays unticked or reads correctly',()=>{
  for(const t of ['Please waive the $150 fee.','I will waive the $150 fee IF approved.','I will waive the $150 fee, subject to approval.','I waived $150k of the fee.',
    'I waived half of the $150 fee.','I will waive the $50 fee and the $80 fee.','Waive the $150 fee.'])assert.equal(read(t).fee.sure,false,t);
  assert.equal(read('I will waive the $12.5 fee.').fee.cents,1250);
  assert.equal(read('I waived the $1,250.75 fee.').fee.cents,125075);
  for(const t of ['Your visit is the Friday after next.','Your visit is June 12-14.','Your visit is June 12 or 13.','Your visit is June 12 and 13.','Your visit is a week from Friday.'])assert.equal(read(t).visit.sure,false,t);
  assert.equal(read('I will send the invoice tomorrow by 5:30 pm PT.').send.sure,false);
  for(const t of ['I took payment for the $85 service fee.','I forgot to waive the $50 booking fee.','I will waive the call-out fee on the $300 repair.'])assert.equal(read(t).fee.sure,false,t);
  for(const t of ['No appointment available Friday.','I’ll call about your appointment tomorrow.','I’ll see you this Tuesday at 4 pm.'])assert.equal(read(t).visit.sure,false,t);
  assert.equal(read('I will send the invoice tomorrow by 5 p.m. PT.').send.sure,false);
  assert.deepEqual(read('I’ll be there Friday & call ahead.').other,['call ahead.']);
  for(const t of ['I’ll stop by Friday.','You’re booked for Fri at 2pm.','I’ll be there Friday at 10:30.'])assert.deepEqual([read(t).visit.sure,read(t).visit.date],[true,'2026-06-12'],t);
  assert.ok(read('Waived the $50 call-out fee.').fee.sure);assert.equal(read('I’ll send the invoice by 17:00 tomorrow.').send.time,'17:00');
  const call=read('I waived the $50 fee and will call you Thursday.');
  assert.ok(call.fee.sure);assert.deepEqual(call.other,['will call you Thursday.']);
  assert.deepEqual(read('I will waive the $50 fee and the $80 fee.').other,['the $80 fee.']);
});
test('Promises outside the three checks are listed as not watched',()=>{
  assert.deepEqual(read('I’ll call you Thursday. I waived the $150 fee.').other,['I’ll call you Thursday.']);
});
test('Relative dates use the customer’s day, and May is a month',()=>{
  const late=t=>suggestTerms(t,{sentAt:'2026-06-10T03:30:00.000Z',zone:'America/New_York'});
  assert.equal(late('I’ll send the invoice by 5 pm tomorrow.').send.date,'2026-06-10');
  const may=suggestTerms('Your visit is May 4.',ctx).visit;
  assert.equal(may.date,'2027-05-04');assert.ok(may.sure);
});
test('Clock changes refuse skipped and repeated times',()=>{
  assert.equal(zoned('2026-06-10','17:00','America/New_York'),'2026-06-10T21:00:00.000Z');
  assert.equal(zoned('2026-11-01','01:30','America/New_York'),null);
  assert.equal(zoned('2026-03-08','02:30','America/New_York'),null);
  assert.equal(zoned('2026-06-10','09:00','Asia/Kolkata'),'2026-06-10T03:30:00.000Z');
});
test('Confirmed choices become a row the existing checks accept, through a Sheets round trip',()=>{
  const j=buildJob({...base(),text:'=HYPERLINK("x")\tline\nbreak'},records);
  configure(j.row);
  const cells=j.tsv.split('\t');
  assert.equal(cells.length,schema().Jobs.length);assert.ok(!/[\r\n]/.test(j.tsv));
  assert.ok(cells[schema().Jobs.indexOf('promise')].startsWith("'="));
  const saved=cells.map(c=>c.replace(/^'/,''));
  const book=tables({valueRanges:Object.entries(schema()).map(([t,h])=>({values:t==='Jobs'?[h,saved]:[h]}))});
  assert.equal(requests(book).length,1);
  assert.equal(j.row.deadline,'2026-06-10T21:00:00.000Z');assert.ok(j.subject.includes('in_104')&&j.subject.includes(j.row.revision_token));
});
test('Wrong or unmatchable records are refused',()=>{
  const bad=(edit,why)=>{const f=base();edit(f);assert.throws(()=>buildJob(f,records),why)};
  bad(f=>f.visit.eventId='evt200',/different customers/);
  bad(f=>f.visit.eventId='evt300',/no customer invited/);
  bad(f=>f.fee.lineId='il_105',/that charge is \$75/);
  bad(f=>f.fee.lineId='',/Choose the charge/);
  bad(f=>f.email='nora@example.com',/not the customer/);
  const zero=structuredClone(records);zero.invoices[0].lines[1].cents=0;
  assert.throws(()=>buildJob({...base(),fee:{on:true,cents:15000,lineId:'il_105'}},zero),/already shows \$0/);
  assert.match(buildJob({...base(),customer:'Nora Chen'},records).warnings.join(),/John Rivera/);
  bad(f=>f.send.time='',/clear sending date/);
  bad(f=>{f.send.date='2026-06-09';f.send.time='09:00'},/after the message/);
  bad(f=>f.sentAt='2026-06-20T00:00:00Z',/future/);
  bad(f=>{f.visit.on=f.fee.on=f.send.on=false},/at least one/);
});
test('The calendar never overrides the promise',()=>{
  const moved=structuredClone(records);moved.events[0].date='2026-06-11';
  const j=buildJob(base(),moved);
  assert.equal(j.row.expected_date,'2026-06-12');assert.match(j.warnings[0],/Thursday, June 11/);
});
const run=(form,cal,inv,late)=>{
  const at='2026-06-09T16:00:00.000Z',{row}=buildJob(form,records);
  const book={Jobs:[row],Imports:[],Findings:[],Reviews:[],Evidence:[]};
  const items=requests(book);
  book.Evidence=collect(items,[{json:cal}],[{json:inv}],[{json:{}}],[{json:{}}],at);
  return morning(report(book,audit(book,at),at),at);
};
const cal={id:'evt104',status:'confirmed',attendees:[{email:'john@example.com'}],start:{date:'2026-06-12'}};
const bill=c=>({id:'in_104',status:'draft',customer_email:'john@example.com',currency:'usd',lines:{has_more:false,data:[{id:'il_104',amount:c}]}});
test('A single promise is really checked, and only clears on evidence',()=>{
  const visit={...base(),fee:{on:false},send:{on:false}};
  assert.equal(run(visit,cal,{error:true}).quiet,true);
  assert.equal(run(visit,{error:true},{error:true}).quiet,false);
  const fee={...base(),visit:{on:false},send:{on:false}};
  assert.equal(run(fee,{error:true},bill(0)).quiet,true);
  assert.match(run(fee,{error:true},bill(15000)).items[0].title,/The \$150 you waived is still/);
});
test('An appointment without its promised date stops the audit instead of passing',()=>{
  const {row}=buildJob(base(),records);row.expected_date='';
  assert.throws(()=>audit({Jobs:[row]},'2026-06-09T16:00:00.000Z'),/appointment date/);
});
test('A late send is reported as late, not as an all-clear',()=>{
  const at='2026-06-11T13:00:00.000Z',{row}=buildJob({...base(),visit:{on:false},fee:{on:false}},records);
  const s={observedAt:at,delivery:{id:'in_104',sentAt:'2026-06-10T21:01:00.000Z',proof:'Gmail'}};
  const book={Jobs:[row],Evidence:[{job_id:row.job_id,terms_revision:'1',binding:binding(row),observed_at:at,snapshot_json:JSON.stringify(s)}]};
  const b=morning(report(book,audit(book,at),at),at);
  assert.match(b.lead,/kept late/);assert.match(b.covered[0].title,/sent late/);
});
test('A linked, paid invoice counts for a finished job without a waived fee',()=>{
  const row={job_id:'J1',terms_revision:'1'},cfg={job:'J1',customerEmail:'john@example.com',invoiceId:'in_104',feeLineId:'',eventId:''};
  const link=inv=>JSON.parse(collect([{json:{cfg,row}}],[{json:{}}],[{json:inv}],[{json:{}}],[{json:{}}],ctx.sentAt)[0].snapshot_json).invoiceLinked;
  assert.equal(link({...bill(0),status:'paid'}),true);
  assert.equal(link({...bill(0),status:'draft'}),false);
  assert.equal(link({...bill(0),status:'paid',statusCode:500}),false);
  assert.equal(link({...bill(0),status:'paid',customer_email:'else@example.com'}),false);
});

test('Messages that only look like promises are never filled in with confidence',()=>{
  const at={sentAt:'2026-12-29T17:00:00Z',zone:'America/New_York'};
  const cases={fee:['I waived shipping on your $250 order.','I waived a third of the $150 fee.','I waived everything except the $80 delivery fee.','I waived the late fee on your $900 balance.',
      'I waived the $150 fee. Actually, that was a mistake. It still applies.','I removed the $40 item and the charge stays.','I waived the fee over $50.','You said I waived the $150 fee.','Did I waive the $20 fee','I removed the $20 charge from the wrong account.'],
    visit:['Your refund is scheduled for Friday.','Your parts will arrive Friday.','I moved your payment to Friday.','We’ll come by Friday. Make that Monday instead.','Your delivery is scheduled for Friday.','We scheduled your refund visit to the bank Friday.','I booked it for Friday.','Your visit was Monday.','I missed your appointment on Friday.','I saw your visit was moved to Friday by dispatch.'],
    send:['I received the invoice you sent today at 8 am.','I’ll email you tomorrow at noon to discuss the invoice.','I’ll send you a reminder about the invoice tomorrow at noon.','I sent the invoice today at 8 am.','I’ll send the invoice number tomorrow at noon.','I’ll email you after the bill posts tomorrow at noon.']};
  for(const [kind,list] of Object.entries(cases))for(const text of list)assert.equal(suggestTerms(text,at)[kind].sure,false,text);
  const plain={fee:['I waived the $150 installation fee.','I waived $150.','I removed the $40 late fee for you.','We waived your $1,250 setup charge.'],
    visit:['We’ll come by Friday.','I moved your visit to March 3.','Your appointment is on Friday.','We will be there tomorrow.','I rescheduled you for Friday.','Your visit was moved to Friday.'],
    send:['I’ll send the new invoice by noon tomorrow.','We will email you the revised bill Friday at 5 pm.','I’ll send your invoice by Friday at 5 pm.']};
  for(const [kind,list] of Object.entries(plain))for(const text of list){const r=suggestTerms(text,at)[kind];assert.ok(r.sure,text+' '+r.doubts.join(' '))}
});
