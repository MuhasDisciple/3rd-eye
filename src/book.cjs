'use strict';
const {example}=require('./core.cjs');
// Each workflow embeds a copy of its dependencies. No external service is required for the rules.
function schema(){
  return Object.fromEntries(Object.entries({
    Alerts:'finding_id revision job_id priority owner issue next_step observed_at review mode',
    Jobs:'job_id mode customer owner terms_revision promise source customer_email expected_date fee_cents deadline promised_at event_id invoice_id fee_line_id revision_token billable_completed_at',
    Imports:'job_id source payload_json enabled',
    Findings:'finding_id job_id customer check status detail evidence observed_at revision owner active',
    Memory:'memory_id job_id source title detail evidence observed_at active',
    Reviews:'finding_id revision decision reviewer reviewed_at note',
    Evidence:'job_id terms_revision observed_at snapshot_json binding',
    Candidates:'message_id subject quote action deadline_text owner source_link review',
    Notices:'finding_id revision notified_at message_id',
    Health:'last_audit_utc jobs_open alerts_open items_verified instructions'
  }).map(([k,v])=>[k,v.split(' ')]));
}

function samples(at) {
  const {cfg:c,now,snapshot}=example();
  const job={job_id:c.job,mode:'sample',customer:c.customer,owner:'Operations',terms_revision:'1',promise:c.quote,
    source:c.source,customer_email:c.customerEmail,expected_date:c.expectedDate,fee_cents:String(c.feeCents),
    deadline:c.deadline,promised_at:c.promisedAt,event_id:c.eventId,invoice_id:c.invoiceId,
    fee_line_id:c.feeLineId,revision_token:c.revisionToken,billable_completed_at:''};
  const second={...job,job_id:'JOB-105',customer:'Morgan Lee',owner:'Billing',customer_email:'morgan@example.com',
    source:'Work order 105',promise:'Bill the completed service.',billable_completed_at:'2026-06-07T15:00:00Z',
    event_id:'',invoice_id:'',fee_line_id:'',fee_cents:'',expected_date:'',deadline:'',revision_token:''};
  const ext=[
    ['basebase',{memories:[{id:'m1',category:'Service',content:'The office agreed to waive installation.',updated_at:c.promisedAt}]}],
    ['the_machine',{id:'p1',direction:'mine',what:'Confirm the new appointment by telephone.',who:c.customer,due:'2026-06-10',state:'open',made_at:c.promisedAt,sources:['M-81']}],
    ['promise_ledger',{analysis:{account:{kind:'sample',name:c.customer,id:'acct1'},asOf:now,sources:[{id:'a',accountId:'acct1',text:c.quote}],commitments:[{id:'pl1',title:'Waiver',intent:'committed',verdict:'verify',evidence:[{sourceId:'a',quote:'waived the $150 installation fee'}]}]}}],
    ['etherlabs',{finding_key:'ex1',customer_id:'example01',rule_id:'unit_rate',outcome:'finding',severity:'high',currency:'USD',expected_value:'80.00',actual_value:'60.00',difference:'20.00',evidence:{reason:'Sample rate difference to investigate.'}}],
    ['connectai',{structuredContent:{passages:[{chunkId:'a1',text:'Service call confirmed by dispatch.',score:0.85,sourceType:'note',occurredAt:c.promisedAt,breadcrumb:'Service notes'}]}}]
  ];
  snapshot.stage='draft';
  return {Jobs:[job,second],Evidence:[{job_id:job.job_id,terms_revision:'1',observed_at:now,snapshot_json:JSON.stringify(snapshot),binding:'sample'}],
    Imports:ext.map(([source,p])=>({job_id:job.job_id,source,payload_json:JSON.stringify(p),enabled:'yes'})),
    Health:[{last_audit_utc:at,jobs_open:'2',instructions:'Sample records only. Run 3rd Eye 02 to refresh the audit.'}]};
}

function tables(raw){
  const specs=schema(), book={};
  const arrays=raw.valueRanges;
  if(!Array.isArray(arrays)||arrays.length!==Object.keys(specs).length)throw Error('Incomplete workbook response. No changes were made.');
  Object.entries(specs).forEach(([tab,cols],idx)=>{
    const rows=arrays[idx]?.values;
    if(!rows||!Array.isArray(rows[0])||cols.some((c,i)=>rows[0][i]!==c))throw Error('Restore the original header on '+tab+'.');
    book[tab]=rows.slice(1).map(row=>Object.fromEntries(cols.map((c,i)=>[c,String(row[i]??'').trim()])));
  });
  return book;
}
function values(tab,rows) {
  return rows.map(r=>schema()[tab].map(c=>String(r[c]??'')));
}
function changes(old,updated){
  const data=[];
  for(const [tab,rows] of Object.entries(updated)){
    if(!['Findings','Alerts','Memory','Evidence','Health'].includes(tab))throw Error('Write denied.');
    const count=Math.max(rows.length,(old[tab]||[]).length);
    if(!count)continue;
    if(count>999)throw Error('More than 999 '+tab+' records. Split the workbook before continuing.');
    const empty=Array(count-rows.length).fill({});
    const cols=schema()[tab];
    data.push({range:tab+'!A2:'+String.fromCharCode(64+cols.length)+(count+1),majorDimension:'ROWS',values:values(tab,rows.concat(empty))});
  }
  return {valueInputOption:'RAW',data};
}
function configure(row){
  const cleanId=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
  if(!cleanId.test(row.job_id)||!cleanId.test(row.terms_revision)||!row.customer||!row.owner||!row.promise||!row.source)throw Error('A job is missing a reference, customer, owner, promise, revision or source.');
  const hasVisit=!!row.expected_date,hasFee=!!row.fee_cents,hasMail=!!row.deadline;
  const iso=x=>/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x.slice(0,10)).toISOString().slice(0,10)===x.slice(0,10);
  const invalid=reason=>{throw Error(row.job_id+' • Check '+reason+'.');};
  // A leftover reference means a promise was only half entered. Dropping the
  // check silently would let the brief report an all-clear.
  if(row.event_id&&!hasVisit)invalid('the promised appointment date. An event ID was entered without one');
  if(row.fee_line_id&&!hasFee)invalid('the waived amount. A fee line was entered without one');
  if(row.revision_token&&!hasMail)invalid('the sending deadline. A revision was entered without one');
  if(!/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(row.customer_email))invalid('the customer email');
  if(hasVisit && (!/^[\w-]{3,300}$/.test(row.event_id)||!iso(row.expected_date+'T00:00:00Z')))invalid('the appointment ID and date');
  if(row.invoice_id && !/^in_\w+$/.test(row.invoice_id))invalid('the invoice identifier');
  if(hasFee && (!row.invoice_id||!/^il_\w+$/.test(row.fee_line_id)||!/^[1-9]\d{0,9}$/.test(row.fee_cents)))invalid('the invoice, fee line and amount in cents');
  if(hasMail && (!row.invoice_id||!iso(row.promised_at)||!iso(row.deadline)||Date.parse(row.deadline)<=Date.parse(row.promised_at)||
     !/^[A-Za-z0-9_-]{3,48}$/.test(row.revision_token)||row.revision_token===row.invoice_id))invalid('the invoice, revision and timestamps');
  if(row.billable_completed_at&&!iso(row.billable_completed_at))invalid('the billable completion time');
  if(!hasVisit&&!hasFee&&!hasMail&&!row.billable_completed_at)invalid('at least one check');
  return {job:row.job_id,customer:row.customer,customerEmail:row.customer_email,eventId:row.event_id,invoiceId:row.invoice_id,
    feeLineId:row.fee_line_id,expectedDate:row.expected_date,feeCents:Number(row.fee_cents),deadline:row.deadline,
    promisedAt:row.promised_at,revisionToken:row.revision_token};
}
function binding(row){
  return JSON.stringify(schema().Jobs.map(k=>String(row[k]||'').trim()));
}
function jobs(book){
  const ids=new Set();
  const rows=book.Jobs.filter(row=>Object.values(row).some(Boolean)&&row.mode!=='off');
  for(const row of rows){
    if(!['sample','live'].includes(row.mode))throw Error('Job mode must be sample, live or off.');
    if(ids.has(row.job_id))throw Error('Duplicate job ID. Correct the Jobs tab.');
    ids.add(row.job_id);
    configure(row);
  }
  if(rows.length>50)throw Error('This release supports up to 50 active jobs per workbook.');
  return rows;
}
module.exports={schema,samples,tables,values,changes,configure,binding,jobs};
