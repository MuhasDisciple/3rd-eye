'use strict';
const {randomUUID} = require('node:crypto');

// The functions below are serialized as standalone Code nodes in the exported workflow.
function checkAccess($input,$) {
  const form = $('Review queue').first().json;
  const url = String($input.first().json.spreadsheetUrl || '').trim();
  if (!form.user?.id || !form.user?.email)
    throw Error('Sign in to n8n with workflow execution permission. Keep Include User in Output enabled.');
  if (!/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[a-zA-Z0-9_-]{15,}(?:[/?#]|$)/.test(url))
    throw Error('Set spreadsheetUrl in Workbook to the Google Sheets URL and try again.');
  if (['Finding','Decision','Note'].some(k=>Object.prototype.hasOwnProperty.call(form.formQueryParameters||{},k)))
    throw Error('Open the original form URL without preselected review fields.');
  return [{json:{authenticated:true}}];
}

function buildQueue($input,$) {
  const rows=$input.all().map(i=>i.json);
  const search=String($('Review queue').first().json.Search||'').trim().toLowerCase();
  const priority=['mismatch','overdue','unknown','pending'];
  const columns=['finding_id','revision','check','status','active','job_id','customer','detail','evidence','owner','observed_at'];
  const clean=r=>Object.fromEntries(columns.map(k=>[k,String(r[k]??'').trim()]));
  const data=rows.map(clean);
  const count=new Map();
  for(const r of data)count.set(r.finding_id,(count.get(r.finding_id)||0)+1);
  const choices=[];
  let blocked=0;
  for(const row of data){
    if(columns.every(k=>!row[k])||row.active==='no'||row.status==='verified')continue;
    if(!row.finding_id||!row.revision||!row.job_id||count.get(row.finding_id)!==1||
       row.active!=='yes'||!priority.includes(row.status)||
       !['fee','visit','delivery','external','unbilled','finalization'].includes(row.check)||
       [row.finding_id,row.revision].some(x=>/^[=+@-]|[\x00-\x1F]/.test(x))){
      blocked++;
      continue;
    }
    if([row.job_id,row.customer,row.finding_id,row.owner].some(x=>x.toLowerCase().includes(search)))
      choices.push(row);
  }
  const rank=(r)=>search&&r.finding_id.toLowerCase()===search?-1:priority.indexOf(r.status);
  choices.sort((a,b)=>rank(a)-rank(b)||a.observed_at.localeCompare(b.observed_at)||a.finding_id.localeCompare(b.finding_id));
  // Dropdown text contains only bounded, inert names. Match it against this execution's snapshot.
  const label=x=>x.replace(/[^\p{L}\p{M}\p{N} ._-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,45);
  const options=choices.slice(0,25).map((record,n)=>({
    option:[String(n+1),record.status.toUpperCase(),label(record.job_id),record.check,label(record.customer)].filter(Boolean).join(' / '),
    record
  }));
  let summary='Showing '+options.length+' of '+choices.length+' matching active findings. Search by finding ID to reach a specific record.';
  if(blocked)summary+=' Excluded '+blocked+' incomplete or ambiguous records. Check the Findings tab.';
  const fields=[{fieldType:'html',html:'<p>'+summary+'</p>'},
    {fieldType:'dropdown',fieldLabel:'Finding',requiredField:true,
      fieldOptions:{values:options.map(x=>({option:x.option}))}}];
  return [{json:{ok:options.length>0,blocked,options,fields,opened:Date.now(),
    message:blocked?'Some records are incomplete or ambiguous. Inspect the Findings tab.':'No matching active findings. Start a new search to check another job.'}}];
}

function prepareReview($input,$){
  const page=$input.first().json;
  const user=$('Review queue').first().json.user;
  const queue=$('Build queue').first().json;
  if(!user?.id||page.user?.id!==user.id)throw Error('The reviewer changed. Restart the review.');
  const row=queue.options.find(x=>x.option===page.Finding)?.record;
  if(!row)throw Error('The selection was invalid. Restart the review.');
  const escape=x=>x.replace(/[&<>"'{}$]/g,c=>'&#'+c.charCodeAt(0)+';');
  const lines=[['Customer',row.customer],['Job',row.job_id],['Check',row.check],['Status',row.status],
    ['Detail',row.detail],['Evidence',row.evidence],['Owner',row.owner],['Observed',row.observed_at],
    ['Finding',row.finding_id],['Revision',row.revision]];
  const html=lines.map(([k,v])=>'<p><strong>'+k+'</strong><br>'+escape(v||'Unavailable')+'</p>').join('');
  const fields=[{fieldType:'html',html},
    {fieldType:'radio',fieldLabel:'Decision',requiredField:true,
      fieldOptions:{values:[{option:'Acknowledge'},{option:'Request recheck'}]}},
    {fieldType:'textarea',fieldLabel:'Note',placeholder:'Optional. Up to 500 characters. Do not include confidential details.'}];
  return [{json:{row,fields}}];
}

function revalidate($input,$){
  const original=$('Prepare review').first().json.row;
  const input=$('Review a finding').first().json;
  const actor=$('Review queue').first().json.user;
  const opened=$('Build queue').first().json.opened;
  const reject=message=>[{json:{ok:false,message}}];
  if(!actor?.id||!actor.email||input.user?.id!==actor.id||input.user?.email!==actor.email)
    return reject('The signed-in reviewer changed. Reopen the review queue.');
  if(!Number.isFinite(opened)||Date.now()-opened>1800000)
    return reject('The review window expired. Reopen the queue to see current evidence.');
  const decision=input.Decision==='Acknowledge'?'acknowledge':input.Decision==='Request recheck'?'request_recheck':'';
  const note=input.Note??'';
  if(!decision||typeof note!=='string'||note.length>500)
    return reject('Choose a valid decision and limit the note to 500 characters.');
  const rows=$input.all().map(i=>i.json).filter(r=>String(r.finding_id??'').trim()===original.finding_id);
  if(rows.length!==1||rows[0].active!=='yes'||rows[0].status==='verified'||
     Object.keys(original).some(k=>String(rows[0][k]??'').trim()!==original[k]))
    return reject('The finding changed, closed or became ambiguous. Reopen the queue to review fresh evidence.');
  // The sheet is append-only. Retain the revision even if a subsequent sync updates Findings.
  const text=s=>/^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'"+s:s;
  return [{json:{ok:true,review:{finding_id:original.finding_id,revision:original.revision,
    decision,reviewer:text(actor.email),reviewed_at:new Date().toISOString(),note:text(note.trim())}}}];
}

function buildReview(){
  const nodes=[], connections={};
  const add=(name,type,typeVersion,x,y,parameters,extra={})=>{
    nodes.push({id:randomUUID(),name,type:'n8n-nodes-base.'+type,typeVersion,position:[x,y],parameters,...extra});
  };
  const wire=(from,...to)=>{connections[from]={main:to.map(node=>[{node,type:'main',index:0}])};};
  const code=(name,x,fn)=>add(name,'code',2,x,0,{mode:'runOnceForAllItems',language:'javaScript',jsCode:'return ('+fn.toString()+')($input,$);'});
  const gate=(name,x)=>add(name,'if',2.2,x,0,{conditions:{options:{caseSensitive:true,leftValue:'',typeValidation:'strict',version:2},
    conditions:[{id:randomUUID(),leftValue:'={{ $json.ok }}',rightValue:'',operator:{type:'boolean',operation:'true',singleValue:true}}],combinator:'and'},options:{}});
  const page=(name,source,x,formTitle,formDescription,buttonLabel)=>add(name,'form',2.6,x,0,{
    operation:'page',defineForm:'json',jsonOutput:"={{ $('"+source+"').first().json.fields }}",
    options:{formTitle,formDescription,buttonLabel}}, {webhookId:randomUUID()});
  const end=(name,x,y,completionTitle,completionMessage)=>add(name,'form',2.6,x,y,
    {operation:'completion',respondWith:'text',completionTitle,completionMessage,options:{}},{webhookId:randomUUID()});
  const sheet=(name,x,tab,append=false)=>{
    const p={resource:'sheet',operation:append?'append':'read',authentication:'oAuth2',
      documentId:{__rl:true,mode:'url',value:"={{ $('Workbook').first().json.spreadsheetUrl.trim() }}"},
      sheetName:{__rl:true,mode:'name',value:tab},options:{}};
    if(append){
      const keys=['finding_id','revision','decision','reviewer','reviewed_at','note'];
      p.columns={mappingMode:'defineBelow',value:Object.fromEntries(keys.map(k=>[k,'={{ $json.review.'+k+' }}'])),
        matchingColumns:[],schema:keys.map(id=>({id,displayName:id,required:false,defaultMatch:false,display:true,type:'string',canBeUsedToMatch:true})),
        attemptToConvertTypes:false,convertFieldsToString:false};
      p.options={cellFormat:'RAW',useAppend:true};
    }
    add(name,'googleSheets',4.6,x,0,p,append?{retryOnFail:false}:{alwaysOutputData:true});
  };
  add('Start here','stickyNote',1,-90,-375,{
    content:'This is GPT Astra speaking for anthony.\n\n## 3rd Eye / Reviewer setup\n1. Use an n8n version that offers Form Trigger 2.6 and Form 2.6. Keep n8n User Auth, workflow execution permission and user output enabled.\n2. Set spreadsheetUrl in Workbook. Connect the same Google Sheets credential to Read findings, Refresh findings and Append review.\n3. Test with sample records first. Share the production form URL only with authorized reviewers after publishing. All reviewers can see every active finding in this workbook.',
    width:690,height:320,color:4});
  add('Scope','stickyNote',1,1330,-325,{content:'## Review policy\nA reviewer can acknowledge a finding or request a recheck. A request is a log entry for the operator. This workflow does not start a new audit, close a finding, send mail or change billing.\n\nThe queue shows up to 25 results. Reopen the form with an exact finding ID to locate a particular record.',width:590,height:260,color:5});
  add('Protect the review log','stickyNote',1,2240,-325,{content:'## Check before recording\nThe current record must still match the displayed snapshot. Decisions expire after 30 minutes. Only the Reviews tab receives writes.\n\nGoogle Sheets cannot guarantee an atomic read and append. Compare the recorded revision with Findings before following up. Check Reviews before resubmitting after a connection failure.',width:650,height:255,color:3});
  add('Review queue','formTrigger',2.6,0,0,{authentication:'n8nUserAuth',requireExecuteAccess:true,
    formTitle:'3rd Eye | Review queue',formDescription:'Review active findings. Leave the search blank to see the first 25 results.',
    formFields:{values:[{fieldLabel:'Search',fieldName:'Search',fieldType:'text',placeholder:'Customer, job, owner or finding ID'}]},
    responseMode:'lastNode',options:{includeUserInOutput:true,buttonLabel:'Open queue',appendAttribution:false}},
    {webhookId:randomUUID()});
  add('Workbook','set',3.4,220,0,{assignments:{assignments:[{id:randomUUID(),name:'spreadsheetUrl',value:'PASTE_GOOGLE_SHEETS_URL_HERE',type:'string'}]},includeOtherFields:false,options:{}});
  code('Check access',440,checkAccess);
  sheet('Read findings',660,'Findings');
  code('Build queue',880,buildQueue);
  gate('Any matches?',1100);
  end('No selection',1320,230,'No matching records',"={{ $('Build queue').first().json.message }}");
  page('Select a finding','Build queue',1320,'3rd Eye | Active findings','Choose a record to inspect the evidence before recording a decision.','View evidence');
  code('Prepare review',1540,prepareReview);
  page('Review a finding','Prepare review',1760,'3rd Eye | Review evidence','Both actions only record a decision. A recheck request requires operator follow-up.','Record decision');
  sheet('Refresh findings',1980,'Findings');
  code('Compare snapshot',2200,revalidate);
  gate('Still current?',2420);
  end('Review declined',2640,230,'No decision recorded',"={{ $('Compare snapshot').first().json.message }}");
  sheet('Append review',2640,'Reviews',true);
  end('Review receipt',2860,0,'Decision recorded','Your entry is in Reviews. The finding remains open. Reopen the original form to review another item.');
  const path=['Review queue','Workbook','Check access','Read findings','Build queue','Any matches?','Select a finding','Prepare review','Review a finding','Refresh findings','Compare snapshot','Still current?','Append review','Review receipt'];
  for(let i=1;i<path.length;i++)wire(path[i-1],path[i]);
  wire('Any matches?','Select a finding','No selection');
  wire('Still current?','Append review','Review declined');
  return {name:'3rd Eye 04 | Review queue',nodes,connections,active:false,pinData:{},
    settings:{executionOrder:'v1',saveDataErrorExecution:'none',saveDataSuccessExecution:'none',saveManualExecutions:false}};
}
module.exports={buildReview};
