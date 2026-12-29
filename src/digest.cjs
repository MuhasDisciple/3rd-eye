'use strict';
const {randomUUID}=require('node:crypto');

// These functions run in n8n Code nodes. Keep credentials out of the workflow.
function validateSettings($input){
  const config=$input.first().json;
  const url=String(config.spreadsheetUrl||'').trim();
  if(!/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[a-zA-Z0-9_-]{15,}(?:[/?#]|$)/.test(url))
    throw Error('Paste the Google Sheets URL into spreadsheetUrl in Digest settings.');
  const email=config.operatorEmail;
  // Intentionally restrict this field to one ordinary mailbox, without display names or lists.
  if(config.enableSending===true && (typeof email!=='string'||email.length>254||
      /[\s\r\n]/.test(email)||email.includes('..')||email.split('@')[0].length>64||
      !/^[a-z0-9_+-](?:[a-z0-9._+-]*[a-z0-9_+-])?@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,63}$/i.test(email)))
    throw Error('Sending requires one fixed internal operator email in Digest settings.');
  return [{json:{enableSending:config.enableSending===true}}];
}

function prepareDigest($input,$){
  const now=Date.now();
  const text=v=>['string','number'].includes(typeof v)?String(v).trim():'';
  const code=v=>v&&v.length<=256&&!/^[=+@-]|[\u0000-\u001f\u007f]/.test(v);
  const key=(id,rev)=>JSON.stringify([id,rev]);
  const sent=new Set(),unique=new Map(),ambiguous=new Set();
  const stats={sample:0,invalid:0,stale:0,acknowledged:0,notified:0,ambiguous:0,fresh:0,deferred:0};
  const empty=row=>Object.entries(row).every(([k,v])=>k==='row_number'||v===null||v==='');
  for(const {json:row} of $('Read notices').all()){
    if(empty(row))continue;
    const id=text(row.finding_id),rev=text(row.revision);
    if(!code(id)||!code(rev)||!text(row.message_id)||!text(row.notified_at))
      throw Error('A Notices row is incomplete. Check Gmail Sent and repair the log before sending.');
    sent.add(key(id,rev));
  }
  const columns=['finding_id','revision','job_id','priority','owner','issue','next_step','observed_at','review','mode'];
  for(const {json:source} of $input.all()){
    if(empty(source))continue;
    const row=Object.fromEntries(columns.map(k=>[k,text(source[k])]));
    if(row.mode==='sample'){stats.sample++;continue;}
    if(row.mode!=='live'||!code(row.finding_id)){stats.invalid++;continue;}
    const old=unique.get(row.finding_id);
    if(old&&JSON.stringify(row)!==JSON.stringify(old))ambiguous.add(row.finding_id);
    unique.set(row.finding_id,row);
  }
  const available=[];
  for(const row of unique.values()){
    if(ambiguous.has(row.finding_id)){stats.ambiguous++;continue;}
    const stamp=row.observed_at.replace(/([+-]\d\d:\d\d)Z$/,'$1');
    const time=Date.parse(stamp);
    if(!code(row.revision)||!row.job_id||!row.issue||!['urgent','review'].includes(row.priority)||
       !['none','acknowledge','request_recheck'].includes(row.review)||
       !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(stamp)||
       !Number.isFinite(time)||time>now){stats.invalid++;continue;}
    if(now-time>30*60*1000){stats.stale++;continue;}
    stats.fresh++;
    if(row.review==='acknowledge'){stats.acknowledged++;continue;}
    if(sent.has(key(row.finding_id,row.revision))){stats.notified++;continue;}
    available.push({...row,time});
  }
  available.sort((a,b)=>Number(b.priority==='urgent')-Number(a.priority==='urgent')||
    a.time-b.time||a.finding_id.localeCompare(b.finding_id));
  const top=available.slice(0,20);
  stats.deferred=available.length-top.length;
  const enabled=$('Validate settings').first().json.enableSending===true;
  const send=enabled&&top.length>0;
  let reason=send?'Ready for Gmail':'Preview only. Sending is disabled.';
  if(!top.length)reason=stats.stale&&!stats.fresh?'Stale feed. Refresh Alerts before sending.':
    stats.invalid||stats.ambiguous?'No eligible findings. Inspect invalid or conflicting rows.':
    !stats.fresh?'No live records. Feed freshness is unknown.':'No new unacknowledged revisions.';
  const line=(s,n=240)=>s.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]+/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
  const parts=['3rd Eye  /  Internal review','Generated '+new Date(now).toISOString(),
    'Open the review queue to verify each item against the source records.'];
  top.forEach((r,i)=>{
    parts.push('',
      (i+1)+'. '+r.priority.toUpperCase()+'  /  '+line(r.job_id,80)+(r.review==='request_recheck'?'  /  RECHECK REQUESTED':''),
      line(r.issue),'Next step - '+line(r.next_step||'Inspect the source record.'),
      'Owner - '+line(r.owner||'Unassigned',80),
      'Finding - '+line(r.finding_id,256)+'  /  Revision '+line(r.revision,256),
      'Observed '+new Date(r.time).toISOString());
  });
  if(stats.deferred)parts.push('',stats.deferred+' additional items remain in the review queue.');
  if(stats.stale||stats.invalid||stats.ambiguous)
    parts.push('', 'Excluded '+stats.stale+' stale, '+stats.invalid+' invalid and '+stats.ambiguous+' ambiguous records. Check the Alerts feed.');
  const subject='3rd Eye | '+top.length+' new or changed '+(top.length===1?'finding':'findings');
  const notices=top.map(({finding_id,revision})=>({finding_id,revision}));
  return [{json:{send,reason,stats,subject,body:top.length?parts.join('\n'):'',notices}}];
}

function requireReceipt($input,$){
  const result=$input.all();
  const msg=result[0]?.json;
  const batch=$('Prepare digest').first().json;
  if(!batch.send||!batch.notices.length||batch.notices.length>20||
     result.length!==1||msg?.error||typeof msg?.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(msg.id))
    throw Error('Gmail did not confirm one message ID. Inspect Sent and Notices before retrying.');
  const notified_at=new Date().toISOString();
  return batch.notices.map(({finding_id,revision})=>({json:{finding_id,revision,notified_at,message_id:msg.id}}));
}

function buildDigest(){
  const nodes=[],connections={};
  const add=(name,type,typeVersion,x,y,parameters,extras={})=>
    nodes.push({name,id:randomUUID(),type:'n8n-nodes-base.'+type,typeVersion,position:[x,y],parameters,...extras});
  const code=(name,x,fn)=>add(name,'code',2,x,0,{language:'javaScript',mode:'runOnceForAllItems',jsCode:'return ('+fn.toString()+')($input,$);'});
  const link=(name,...outputs)=>{connections[name]={main:outputs.map(node=>[{node,type:'main',index:0}])};};
  const sheet=(name,x,tab,append=false)=>{
    const p={resource:'sheet',operation:append?'append':'read',authentication:'oAuth2',
      documentId:{__rl:true,mode:'url',value:"={{ $('Digest settings').first().json.spreadsheetUrl.trim() }}"},
      sheetName:{__rl:true,mode:'name',value:tab},options:{}};
    if(append){
      const keys=['finding_id','revision','notified_at','message_id'];
      p.columns={mappingMode:'defineBelow',matchingColumns:[],
        value:Object.fromEntries(keys.map(k=>[k,'={{ $json.'+k+' }}'])),
        schema:keys.map(id=>({id,displayName:id,required:false,defaultMatch:false,display:true,type:'string',canBeUsedToMatch:true})),
        attemptToConvertTypes:false,convertFieldsToString:false};
      p.options={cellFormat:'RAW',useAppend:true};
    }
    add(name,'googleSheets',4.6,x,0,p,append?{retryOnFail:false}:{alwaysOutputData:true,executeOnce:true});
  };
  add('Start here','stickyNote',1,-100,-435,{
    content:'This is GPT Astra speaking for anthony.\n\n## 3rd Eye 06 / Internal digest\n1. Set spreadsheetUrl in Digest settings. Add the same Google Sheets credential to Read notices, Read alerts and Append notices. Connect Gmail to Send internal digest.\n2. Keep enableSending off. Execute manually and inspect Prepare digest. Sample rows never enter the digest.\n3. Select one authorized internal mailbox in operatorEmail and turn on enableSending only after checking the preview. Manual runs can now send email.\n4. Publish only after validating delivery. Poll every 15 minutes for new revisions. Keep Alerts fresher than 30 minutes.',
    width:760,height:345,color:4});
  add('Delivery policy','stickyNote',1,830,-350,{
    content:'## One private digest per run\nOnly current live findings qualify. The workflow excludes acknowledged items, conflicting records, invalid timestamps and previously logged revisions. At most 20 findings appear, with urgent items first. The operator must investigate requests for a recheck. No customer messages are sent.',
    width:640,height:255,color:5});
  add('Recovery','stickyNote',1,1570,-360,{
    content:'## Check Sent before retrying\nRun one copy at a time. Gmail and Sheets cannot commit together. If Gmail accepts the message and the log write fails, pause the schedule and compare Sent with Notices. Restore any missing receipt rows before running again. A Gmail ID confirms acceptance, not inbox delivery.',
    width:625,height:260,color:3});
  add('Run manually','manualTrigger',1,0,-30,{});
  add('Every 15 minutes','scheduleTrigger',1.2,0,175,{rule:{interval:[{field:'minutes',minutesInterval:15}]}});
  const fields=[['spreadsheetUrl','PASTE_GOOGLE_SHEETS_URL_HERE'],['operatorEmail',''],['enableSending',false]];
  add('Digest settings','set',3.4,245,0,{assignments:{assignments:fields.map(([name,value])=>({id:randomUUID(),name,value,type:typeof value}))},includeOtherFields:false,options:{}});
  code('Validate settings',465,validateSettings);
  sheet('Read notices',685,'Notices');
  sheet('Read alerts',905,'Alerts');
  code('Prepare digest',1125,prepareDigest);
  add('Send enabled and ready?', 'if',2.2,1345,0,{conditions:{options:{caseSensitive:true,leftValue:'',typeValidation:'strict',version:2},
    conditions:[{id:randomUUID(),leftValue:'={{ $json.send }}',rightValue:'',operator:{type:'boolean',operation:'true',singleValue:true}}],combinator:'and'},options:{}});
  add('Preview or no eligible items','noOp',1,1565,230,{});
  add('Send internal digest','gmail',2.1,1565,0,{resource:'message',operation:'send',
    sendTo:"={{ $('Digest settings').first().json.operatorEmail }}",subject:'={{ $json.subject }}',emailType:'text',
    message:'={{ $json.body }}',options:{appendAttribution:false}},{retryOnFail:false,alwaysOutputData:true,executeOnce:true});
  code('Require Gmail receipt',1785,requireReceipt);
  sheet('Append notices',2005,'Notices',true);
  link('Run manually','Digest settings');
  link('Every 15 minutes','Digest settings');
  link('Digest settings','Validate settings');
  link('Validate settings','Read notices');
  link('Read notices','Read alerts');
  link('Read alerts','Prepare digest');
  link('Prepare digest','Send enabled and ready?');
  link('Send enabled and ready?','Send internal digest','Preview or no eligible items');
  link('Send internal digest','Require Gmail receipt');
  link('Require Gmail receipt','Append notices');
  return {name:'3rd Eye 06 | Internal digest',nodes,connections,active:false,pinData:{},
    settings:{executionOrder:'v1',saveDataErrorExecution:'none',saveDataSuccessExecution:'none',saveManualExecutions:false}};
}
module.exports={buildDigest,prepareDigest};
