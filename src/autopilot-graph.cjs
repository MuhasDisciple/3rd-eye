'use strict';
const {randomUUID}=require('node:crypto');
const {authorize,localClock,deadline,ledger,planScan,prepareMail,records,scheduleBrief,checkWrite}=require('./autopilot.cjs');

function buildAutopilot(){
  const nodes=[],connections={},base='https://gmail.googleapis.com/gmail/v1/users/me/';
  const sheet="={{ 'https://sheets.googleapis.com/v4/spreadsheets/' + $('Authorize').first().json.id + '/values/";
  const read=sheet+"Autopilot!A1:L?valueRenderOption=UNFORMATTED_VALUE' }}";
  const write=sheet.slice(0,-1)+":batchUpdate' }}";
  const add=(name,type,typeVersion,x,y,parameters,extra={})=>nodes.push({name,type:'n8n-nodes-base.'+type,
    typeVersion,position:[x*240,y],id:randomUUID(),parameters,...extra});
  const wire=(a,...dest)=>connections[a]={main:dest.map(node=>[{node,type:'main',index:0}])};
  const chain=(...keys)=>keys.slice(1).forEach((k,i)=>wire(keys[i],k));
  const code=(name,x,y,src,...fns)=>add(name,'code',2,x,y,{language:'javaScript',mode:'runOnceForAllItems',
    jsCode:fns.map(f=>f.toString()).join('\n')+'\n'+src});
  const branch=(name,x,y,key)=>add(name,'if',2.2,x,y,{conditions:{options:{caseSensitive:true,typeValidation:'strict',version:2,leftValue:''},
    conditions:[{id:randomUUID(),leftValue:'={{ $json.'+key+' }}',rightValue:'',operator:{type:'boolean',operation:'true',singleValue:true}}],combinator:'and'},options:{}});
  const http=(name,x,y,url,cred,body,params)=>add(name,'httpRequest',4.2,x,y,{
    url,method:body?'POST':'GET',authentication:'predefinedCredentialType',nodeCredentialType:cred,
    ...(params?{sendQuery:true,queryParameters:{parameters:Object.entries(params).map(([name,value])=>({name,value}))}}:{}),
    ...(body?{sendBody:true,contentType:'json',specifyBody:'json',jsonBody:body}:{}),
    options:{timeout:60000,redirect:{redirect:{followRedirects:false}},batching:{batch:{batchSize:1,batchInterval:150}}}
  },{retryOnFail:false,...(cred==='gmailOAuth2'||cred==='openAiApi'?{onError:'continueRegularOutput',alwaysOutputData:true}:{})});
  const sheets='googleSheetsOAuth2Api',gmail='gmailOAuth2';
  const settings={spreadsheetUrl:'PASTE_GOOGLE_SHEETS_URL_HERE',enableAI:false,scope:'ThirdEyeAI',timeZone:'America/New_York',
    morningHour:8,enableSending:false,operatorEmail:''};
  add('Configure once','stickyNote',1,0,-400,{width:920,height:300,color:4,content:'This is GPT Astra speaking for anthony.\n\n## 3rd Eye 12 / Autonomous promise tracking\nUse a private, blank Autopilot tab with 1,000 rows. Configure the workbook and time zone. Attach one Gmail account, Sheets and OpenAI. Only enable AI after authorizing that scope and provider processing. ThirdEyeAI selects labeled Sent mail. ALL_SENT is a broader opt-in. See docs/AUTOPILOT.md.'});
  add('Operating limits','stickyNote',1,8,-400,{width:920,height:280,color:5,content:'## Verify the first scan manually\nEvery 15 minutes the ledger is checked even without new mail. Plain text only, up to ten new messages from the first 500 in seven days. Check coverage warnings. Use one writer per workbook. No entries in Jobs are required.'});
  add('Delivery','stickyNote',1,18,-400,{width:930,height:280,color:3,content:'## Sending is optional\nKeep enableSending false until a fixed internal mailbox is approved. If enabled, manual runs can also send. Check Sent before retrying a reserved notice. A receipt means Gmail accepted the message. No customer communication or provider adjustments.'});
  add('Test manually','manualTrigger',1,0,0,{});
  add('Every 15 minutes','scheduleTrigger',1.2,0,180,{rule:{interval:[{field:'minutes',minutesInterval:15}]}});
  add('Settings','set',3.4,1,0,{assignments:{assignments:Object.entries(settings).map(([name,value])=>({id:randomUUID(),name,value,type:typeof value}))},includeOtherFields:false,options:{}});
  code('Authorize',2,0,'return authorize($input.first().json);',authorize);
  http('Read ledger',3,0,read,sheets);
  http('Mailbox labels',4,0,base+'labels',gmail,null,{fields:'labels(id,name,type)'});
  code('Limit mail scope',5,0,`
const all=$('Authorize').first().json.scope==='ALL_SENT';
const labels=($input.first().json.labels||[]).filter(l=>l.name==='ThirdEyeAI'&&l.type==='user');
if(!all&&(labels.length!==1||!/^([a-zA-Z0-9_-]+)$/.test(labels[0].id)))
  return [{json:{allowed:false,labelId:'',warning:'ThirdEyeAI label unavailable. Check Gmail permissions and label'}}];
return [{json:{allowed:true,labelId:all?'SENT':labels[0].id}}];`);
  branch('Scope available?',5.5,230,'allowed');
  code('Scope unavailable',7,410,"return [{json:{ids:[],fetch:false,warning:$input.first().json.warning}}];");
  http('Recent sent mail',6,0,base+'messages',gmail,null,{q:'in:sent newer_than:7d',labelIds:'={{ $json.labelId }}',maxResults:'500',fields:'messages(id),nextPageToken,resultSizeEstimate'});
  code('Plan scan',7,0,`
const raw=$('Read ledger').first().json,cfg=$('Authorize').first().json;
ledger(raw,cfg);
try{return [{json:planScan(raw,cfg,$input.first().json,$('Limit mail scope').first().json.labelId)}]}
catch{return [{json:{ids:[],fetch:false,warning:'Mail listing unavailable. Existing timers only'}}]}`,ledger,planScan);
  branch('New mail?',8,0,'fetch');
  code('Select messages',9,0,'return $input.first().json.ids.map(id=>({json:{id}}));');
  http('Read approved mail',10,0,"={{ '"+base+"messages/' + $json.id }}",gmail,null,
    {format:'full',fields:'id,labelIds,internalDate,payload(headers(name,value),mimeType,filename,body(data,attachmentId),parts(mimeType,filename,body(data,attachmentId),parts(mimeType,filename,body(data,attachmentId))))'});
  code('Prepare text',11,0,`
try{return [{json:prepareMail($input.all().map(i=>i.json),$('Plan scan').first().json,Date.now())}]}
catch{return [{json:{extract:false,failed:true}}]}`,prepareMail);
  branch('Readable text?',12,0,'extract');
  code('One request per message',13,0,'return $input.first().json.requests.map(json=>({json}));');
  http('Write promises',14,0,'https://api.openai.com/v1/chat/completions','openAiApi','={{ $json.body }}');
  code('Check source quotes',15,0,`
try{
const answers=$input.all().map((i,n)=>({id:$('One request per message').itemMatching(n).json.id,response:i.json}));
return [{json:{rows:records($('Prepare text').first().json,answers,$('Authorize').first().json.timeZone)}}];
}catch{return [{json:{failed:true,rows:[]}}]}`,localClock,deadline,records);
  code('Record unreadable sources',14,210,"if($input.first().json.failed)return [{json:{failed:true,rows:[]}}];return [{json:{rows:records($input.first().json,[],$('Authorize').first().json.timeZone)}}];",localClock,deadline,records);
  code('Timers only',12,410,'return [{json:{rows:[],plan:$input.first().json}}];');
  code('Prepared rows',16,0,'return $input.all();');
  http('Recheck ledger',17,0,read,sheets);
  code('Rank and reserve',18,0,`
const prepared=$('Prepared rows').first().json;
const plan=prepared.failed?{ids:[],warning:'Mail read or AI extraction failed. Retrying on the next scan'}:prepared.plan||$('Plan scan').first().json;
const output=scheduleBrief($('Read ledger').first().json,$input.first().json,$('Authorize').first().json,
  plan,prepared.rows,Date.now());
return [{json:output}];`,localClock,ledger,scheduleBrief);
  http('Publish ledger',19,0,write,sheets,'={{ $json.batch }}');
  code('Confirm publication',20,0,"return [{json:checkWrite($input.first().json,$('Rank and reserve').first().json,$('Authorize').first().json.id)}];",checkWrite);
  branch('Internal alert enabled?',21,0,'notify');
  add('Brief ready','noOp',1,22,230,{});
  add('Notify operator','gmail',2.1,22,0,{resource:'message',operation:'send',sendTo:"={{ $('Settings').first().json.operatorEmail }}",
    subject:'={{ $json.subject }}',emailType:'text',message:'={{ $json.body }}',options:{appendAttribution:false}},{retryOnFail:false,alwaysOutputData:true,executeOnce:true});
  code('Check Gmail receipt',23,0,`
const id=$input.first().json.id;
if($input.all().length!==1||$input.first().json.error||typeof id!=='string'||!/^[-a-zA-Z0-9_]+$/.test(id))throw Error('Unconfirmed delivery. Check Gmail Sent and the reservation.');
return [{json:{valueInputOption:'RAW',data:[{range:'Autopilot!I1',values:[['Gmail accepted '+id+' at '+new Date().toISOString()]]}]}}];`);
  http('Save receipt',24,0,write,sheets,'={{ $json }}');
  code('Finish',25,0,`
const r=$input.first().json;
if(r.spreadsheetId!==$('Authorize').first().json.id||r.totalUpdatedCells!==1)throw Error('Receipt update unconfirmed. Check Sent.');
return [{json:{...$('Confirm publication').first().json,accepted:true}}];`);
  wire('Test manually','Settings');wire('Every 15 minutes','Settings');
  chain('Settings','Authorize','Read ledger','Mailbox labels','Limit mail scope','Scope available?');
  wire('Scope available?','Recent sent mail','Scope unavailable');
  chain('Recent sent mail','Plan scan','New mail?');
  wire('Scope unavailable','Timers only');
  wire('New mail?','Select messages','Timers only');
  chain('Select messages','Read approved mail','Prepare text','Readable text?');
  wire('Readable text?','One request per message','Record unreadable sources');
  chain('One request per message','Write promises','Check source quotes','Prepared rows');
  wire('Timers only','Prepared rows');wire('Record unreadable sources','Prepared rows');
  chain('Prepared rows','Recheck ledger','Rank and reserve','Publish ledger','Confirm publication','Internal alert enabled?');
  wire('Internal alert enabled?','Notify operator','Brief ready');
  chain('Notify operator','Check Gmail receipt','Save receipt','Finish');
  return {name:'3rd Eye 12 | Autonomous promise tracking',nodes,connections,active:false,pinData:{},
    settings:{executionOrder:'v1',saveDataErrorExecution:'none',saveDataSuccessExecution:'none',saveManualExecutions:false,saveExecutionProgress:false}};
}
module.exports={buildAutopilot};
