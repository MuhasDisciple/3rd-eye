'use strict';
const {samples}=require('../src/book.cjs');
const {example}=require('../src/core.cjs');
const {audit}=require('../src/audit.cjs');
const {report}=require('../src/hub.cjs');
function sampleReport(step=0){
  const {now}=example(),book=samples(now);
  book.Imports=[];
  const [job,bill]=book.Jobs;
  Object.assign(job,{owner:'Billing',deadline:'',revision_token:'',promise:'I moved your appointment to Friday and waived the $150 installation fee.'});
  const original=JSON.parse(book.Evidence[0].snapshot_json);
  const stamp=minutes=>new Date(Date.parse(now)+minutes*60000).toISOString();
  original.autoFinalizeAt=Date.parse(stamp(15))/1000;
  original.delivery=null;
  book.Evidence[0].snapshot_json=JSON.stringify(original);
  const confirmed={...job,job_id:'JOB-106',customer:'Nora Chen',owner:'Dispatch',
    source:'Ticket T-106',event_id:'evt106',invoice_id:'',fee_cents:'',fee_line_id:'',
    promise:'We moved your service visit to Friday.'};
  book.Jobs.push(confirmed);
  book.Evidence.push({job_id:confirmed.job_id,binding:'sample',terms_revision:'1',observed_at:now,
    snapshot_json:JSON.stringify({observedAt:now,visit:{id:confirmed.event_id,date:confirmed.expected_date,proof:'Calendar · evt106 · Friday confirmed'}})});
  const previous=audit(book,now);
  if(step){
    book.Findings=previous.Findings.map(f=>({...f,observed_at:f.observed_at===now?stamp(-5):f.observed_at}));
    original.fee.cents=0;original.fee.proof='Stripe · in_104 · il_104 · $0 after recheck';
    book.Evidence[0].snapshot_json=JSON.stringify(original);
  }
  if(step>=2){
    bill.invoice_id='in_105';
    book.Evidence.push({job_id:bill.job_id,terms_revision:'1',binding:'sample',observed_at:now,
      snapshot_json:JSON.stringify({observedAt:now,invoiceId:bill.invoice_id,invoiceLinked:true})});
  }
  return report(book,audit(book,now),now);
}
const sampleMessage={text:example().cfg.quote+' I’ll call you Thursday to confirm.',sent:'2026-06-09T11:00',customer:'John Rivera'};
// Fictional choices for the Add a promise screen.
function sampleRecords(){
  const {now}=example();
  return {format:'3rd-eye-records/1',at:now,complete:true,events:[
    {id:'evt104',title:'Installation visit',date:'2026-06-12',time:'10:00',emails:['john@example.com']},
    {id:'evt106',title:'Service visit',date:'2026-06-12',time:'14:00',emails:['nora@example.com']}],
  invoices:[{id:'in_104',number:'A-104',customer:'John Rivera',email:'john@example.com',status:'draft',lines:[
      {id:'il_104',description:'Installation fee',cents:15000},{id:'il_103',description:'Water filter',cents:28000}]},
    {id:'in_106',number:'A-106',customer:'Nora Chen',email:'nora@example.com',status:'open',lines:[{id:'il_106',description:'Service call',cents:9500}]}]};
}
module.exports={sampleReport,sampleRecords,sampleMessage};
