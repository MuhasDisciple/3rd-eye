'use strict';
const {jobs,configure,binding}=require('./book.cjs');
const {adapt}=require('./adapter.cjs');

function requests(book){
  const enabled=jobs(book).filter(j=>j.mode==='live'&&j.invoice_id&&j.event_id&&j.deadline&&j.fee_cents);
  if(!enabled.length)throw Error('No live jobs with all three references were found. Run the sample audit or supply a complete test job before polling.');
  if(enabled.length>20)throw Error('Limit each live workbook to 20 complete jobs per poll.');
  return enabled.map(j=>({json:{cfg:configure(j),row:j}}));
}
function collect(items,cal,bills,lists,messages,now){
  // Only a matching event, customer and current terms can update the live case.
  if([cal,bills,lists,messages].some(rs=>rs.length!==items.length))throw Error('Mismatched provider batch. No evidence was replaced.');
  return items.map(({json:{cfg,row}},i)=>{
    const inv=bills[i]?.json, msg=messages[i]?.json;
    const messageId=lists[i]?.json?.messages?.[0]?.id;
    const snap=adapt(cfg,cal[i]?.json,inv,messageId&&msg?.id===messageId?msg:null,now);
    snap.invoiceLinked=!!(snap.fee&&['open','paid'].includes(inv?.status));
    snap.invoiceId=cfg.invoiceId;
    if(snap.fee&&['draft','open','paid'].includes(inv?.status)){
      snap.stage=inv.status;
      if(inv.status==='draft'&&inv.auto_advance===true&&Number.isSafeInteger(inv.automatically_finalizes_at))
        snap.autoFinalizeAt=inv.automatically_finalizes_at;
    }
    return {job_id:cfg.job,terms_revision:row.terms_revision,observed_at:now,snapshot_json:JSON.stringify(snap),binding:binding(row)};
  });
}
function combineEvidence(book,rows){
  const latest=new Map(rows.map(r=>[r.job_id,r]));
  const existing=(book.Evidence||[]).filter(r=>r.job_id&&!latest.has(r.job_id));
  return {Evidence:existing.concat(rows)};
}
module.exports={requests,collect,combineEvidence};
