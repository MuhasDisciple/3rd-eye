'use strict';
const {example,verify,approveDemo}=require('./core.cjs');
const {schema,samples,tables,values,changes,jobs,binding,configure}=require('./book.cjs');
const {audit}=require('./audit.cjs');
const {adapt}=require('./adapter.cjs');
const {bridge}=require('./bridge.cjs');
const {requests,collect,combineEvidence}=require('./sync.cjs');
const signature='This is GPT Astra speaking for anthony.';
const serial=(...fs)=>fs.map(f=>f.toString()).join('\n\n')+'\n';
const gen=serial(example,samples);
const read=serial(schema,tables);
const write=serial(schema,values,changes);
const rules=serial(schema,configure,binding,jobs,bridge,verify,audit,example);
function createBook(book){
  const colors={head:{red:0.04,green:0.25,blue:0.22}, input:{red:0.11,green:0.37,blue:0.56},risk:{red:0.68,green:0.24,blue:0.13}};
  const sheets=Object.entries(schema()).map(([title,keys],idx)=>{
    const headerColor=title==='Alerts'?colors.risk:['Jobs','Imports'].includes(title)?colors.input:colors.head;
    const data=[keys,...values(title,book[title]||[])];
    return {properties:{sheetId:idx+1,title,gridProperties:{rowCount:1000,columnCount:keys.length,frozenRowCount:1,frozenColumnCount:1},tabColorStyle:{rgbColor:headerColor}},
      data:[{startRow:0,startColumn:0,columnMetadata:keys.map(k=>({pixelSize:/promise|evidence|detail|instructions|issue|next_step|payload_json|snapshot_json|quote|binding/.test(k)?380:/_at|deadline|email|finding_id/.test(k)?235:165})),
        rowData:data.map((r,i)=>({values:r.map(v=>({userEnteredValue:{stringValue:String(v)},userEnteredFormat:i===0?{
          backgroundColor:headerColor,textFormat:{bold:true,foregroundColor:{red:1,blue:1,green:1}},verticalAlignment:'MIDDLE'}:
          {wrapStrategy:'WRAP',verticalAlignment:'MIDDLE',numberFormat:{type:'TEXT'}}}))}))}]};
  });
  return {properties:{title:'3rd Eye | Operations review',timeZone:'Etc/UTC'},sheets};
}
function graph(name){
  const nodes=[],connections={};
  let previous='';
  function add(name,type,v,x,y,parameters,extra={}){
    const id='523d6bc1-bbc1-4594-839f-'+String(nodes.length+1).padStart(12,'0');
    nodes.push({id,name,type:'n8n-nodes-base.'+type,typeVersion:v,position:[x,y],parameters,...extra});
    return name;
  }
  function wire(from,to){connections[from]={main:[[{node:to,type:'main',index:0}]]};}
  function chain(name,type,v,x,params,extra){
    add(name,type,v,x,0,params,extra);
    if(previous)wire(previous,name);
    previous=name;
  }
  const start=()=>chain('Run manually','manualTrigger',1,0,{});
  const note=(title,x,body,width=645)=>add(title,'stickyNote',1,x,-312,{content:body,width,height:244,color:x<10?4:5});
  const code=(name,x,jsCode)=>chain(name,'code',2,x,{mode:'runOnceForAllItems',language:'javaScript',jsCode});
  function http(name,x,url,type='googleSheetsOAuth2Api',body='',tolerate=false){
    const auth=type==='header'?{authentication:'genericCredentialType',genericAuthType:'httpHeaderAuth'}:
      {authentication:'predefinedCredentialType',nodeCredentialType:type};
    chain(name,'httpRequest',4.2,x,{method:body?'POST':'GET',url,...auth,
      ...(body?{sendBody:true,contentType:'json',specifyBody:'json',jsonBody:body}:{}),
      options:{timeout:30000,...(tolerate?{batching:{batch:{batchSize:1,batchInterval:200}},response:{response:{neverError:true,responseFormat:'json'}}}:{})}},
      tolerate?{onError:'continueRegularOutput',alwaysOutputData:true}:{});
  }
  const base='https://sheets.googleapis.com/v4/spreadsheets';
  function scheduled(minutes){
    start();
    add('Scheduled check','scheduleTrigger',1.2,0,195,{rule:{interval:[{field:'minutes',minutesInterval:minutes}]}});
    chain('Workbook','set',3.4,220,{assignments:{assignments:[{id:'2568d155-19e4-4be1-bfa8-0018a7a8d8a0',name:'spreadsheetUrl',value:'PASTE_GOOGLE_SHEETS_URL_HERE',type:'string'}]},options:{}});
    wire('Scheduled check','Workbook');
    code('Validate workbook',445,String.raw`
const match=String($input.first().json.spreadsheetUrl||'').trim().match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,})(?:[/?#]|$)/);
if(!match)throw Error('In Workbook, paste the Google Sheets URL from 3rd Eye 01.');
return [{json:{id:match[1]}}];`);
    const ranges=Object.keys(schema()).map(t=>'ranges='+encodeURIComponent(t+'!A:'+String.fromCharCode(64+schema()[t].length))).join('&');
    http('Read workbook',670,"={{ '"+base+"/' + $json.id + '/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&"+ranges+"' }}");
  }
  function result(){
    return {name,nodes,connections,active:false,settings:{executionOrder:'v1',saveDataErrorExecution:'none',
      saveDataSuccessExecution:'none',saveManualExecutions:false,saveExecutionProgress:false},pinData:{},tags:[]};
  }
  const update=(title,x)=>http(title,x,"={{ '"+base+"/' + $('Validate workbook').first().json.id + '/values:batchUpdate' }}",'googleSheetsOAuth2Api','={{ $json }}');
  return {chain,start,note,code,http,scheduled,result,update,base};
}
function buildDemo(){
  const g=graph('3rd Eye 00 | Demonstrate an operational risk review');
  g.start();
  g.code('Two sample jobs',235,gen+'return [{json:samples(example().now)}];');
  g.code('Detect risks',470,rules+'const book=$input.first().json;\nreturn [{json:audit(book,example().now)}];');
  g.code('Recheck after approval',705,serial(verify,example,approveDemo)+
    'const {cfg,snapshot,now}=example();\nconst normal=approveDemo(cfg,snapshot,now,"fee"), race=approveDemo(cfg,snapshot,now,"race");\n'+
    'return [{json:{...$input.first().json, normal:normal.writes, race:race.writes, note:race.note, remaining:verify(cfg,race.next,now).filter(c=>c.status!=="verified")}}];');
  g.code('Read the report',940,'const a=$input.first().json;\nreturn [{json:{scope:"Fictional cases. No provider actions.",risks:a.Alerts.map(r=>[r.job_id,r.issue,r.next_step]),ordinary_adjustments:a.normal,duplicate_adjustments:a.race,result:a.note,remaining_on_original_promise:a.remaining,source_formats:[...new Set(a.Memory.map(m=>m.source).filter(s=>s!=="terms"))],evidence:a.Findings}}];');
  g.note('Getting started',-55,signature+'\n\n## Select Execute workflow\nOpen **Read the report** and select **Output → JSON**. This demonstration uses two fictional jobs, five external data formats and no credentials.');
  g.note('Expected result',615,'## Review the outcome\nA draft still contains a waived fee. A second job lacks a linked invoice. When a colleague corrects the first invoice, the recheck prevents a duplicate adjustment. The email remains outstanding.',540);
  return g.result();
}
function buildSetup(){
  const g=graph('3rd Eye 01 | Create the operations workbook');
  g.start();
  g.code('Prepare the workbook',240,rules+serial(samples,values,createBook)+
    'const now=new Date().toISOString();\nconst book=samples(now);\nreturn [{json:createBook({...book,...audit(book,now)})}];');
  g.http('Create a new spreadsheet',480,g.base+'?fields=spreadsheetId,spreadsheetUrl','googleSheetsOAuth2Api','={{ $json }}');
  g.code('Copy this workbook URL',720,'const {spreadsheetUrl}= $input.first().json;\nreturn [{json:{spreadsheetUrl,next:"Open the workbook. Copy its URL into the Workbook node of 3rd Eye 02. Review the sample jobs before connecting live accounts."}}];');
  g.note('Installation',-55,signature+'\n\n## Run once per company\nConnect **Google Sheets OAuth2** on **Create a new spreadsheet** and execute once. Every run creates a separate spreadsheet containing sample records. Find its link in the final node.',1000);
  return g.result();
}
function buildAudit(){
  const g=graph('3rd Eye 02 | Monitor jobs and prioritize operational risks');
  g.scheduled(5);
  g.code('Evaluate commitments',895,rules+serial(tables)+
    'const book=tables($input.first().json);\nreturn [{json:audit(book,new Date().toISOString())}];');
  g.code('Prepare current records',1120,write+serial(tables)+
    'return [{json:changes(tables($("Read workbook").first().json),$input.first().json)}];');
  g.update('Refresh the audit',1345);
  g.code('Audit summary',1570,'const a=$("Evaluate commitments").first().json;return [{json:{...a.Health[0],urgent:a.Alerts.filter(a=>a.priority==="urgent"),all_alerts:a.Alerts}}];');
  g.note('Instructions',-55,signature+'\n\n## Configure the workbook\nPaste the spreadsheet URL from 3rd Eye 01 into **Workbook**. Use the same Google Sheets OAuth2 credential on **Read workbook** and **Refresh the audit**. Run manually before enabling the schedule.',790);
  g.note('Scope of changes',775,'## Five-minute audit\n3rd Eye replaces the generated Alerts, Memory, Findings and Health views only. Enter records in Jobs and Imports. Acknowledging a finding leaves it open. Billing, calendar and mail records remain unchanged.',930);
  return g.result();
}
function buildSync(combined=false){
  const g=graph('3rd Eye 03 | Collect Calendar, Stripe and Gmail evidence');
  g.scheduled(combined?5:15);
  g.code('Select live jobs',895,read+serial(configure,jobs,requests)+'const started=new Date().toISOString(); return requests(tables($input.first().json)).map(item=>({json:{...item.json,started}}));');
  const cfg="$('Select live jobs').item.json.cfg";
  g.http('Check visit',1120,"={{ 'https://www.googleapis.com/calendar/v3/calendars/primary/events/' + encodeURIComponent($json.cfg.eventId || 'not-tracked') + '?fields=id,kind,status,start,attendees(email)' }}",'googleCalendarOAuth2Api','',true);
  g.http('Check invoice',1345,"={{ 'https://api.stripe.com/v1/invoices/' + encodeURIComponent("+cfg+".invoiceId || 'not-tracked') }}",'header','',true);
  g.http('Find sent record',1570,"={{ 'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=1&fields=messages(id)&q=' + encodeURIComponent('in:sent to:' + "+cfg+".customerEmail + ' subject:\"' + ("+cfg+".invoiceId || 'not-tracked') + '\" subject:\"' + ("+cfg+".revisionToken || 'not-tracked') + '\" after:' + Math.floor((Date.parse("+cfg+".promisedAt) || 0)/1000)) }}",'gmailOAuth2','',true);
  g.http('Read candidate headers',1795,"={{ 'https://gmail.googleapis.com/gmail/v1/users/me/messages/' + encodeURIComponent($json.messages?.[0]?.id || 'no-candidate') + '?format=metadata&fields=id,labelIds,internalDate,payload(headers)' }}",'gmailOAuth2','',true);
  if(combined) return require('./hub.cjs').extend(g,{read,rules,serial,base:g.base,signature});
  g.code('Compare exact references',2020,read+serial(adapt,binding,collect,combineEvidence,values,changes)+
    'const get=n=>$(n).all();\n'+
    'const rows=collect(get("Select live jobs"),get("Check visit"),get("Check invoice"),get("Find sent record"),$input.all(),get("Select live jobs")[0].json.started);\n'+
    'const book=tables($("Read workbook").first().json);\nreturn [{json:changes(book,combineEvidence(book,rows))}];');
  g.update('Store observations',2245);
  g.note('Setup',-55,signature+'\n\n## Optional read-only polling\nSet **Workbook** to the URL from 3rd Eye 01. Connect **Google Sheets OAuth2** on both spreadsheet requests. Start with a complete, authorized test job in live mode. Live jobs with an appointment or invoice are polled.',750);
  g.note('Access',725,'## Separate credentials\nUse Google Calendar OAuth2, a restricted Stripe test key in Header Auth and Gmail OAuth2 for both mail requests. Activity is limited to reading provider records and updating the Evidence tab.',760);
  g.note('Interpretation',1520,'## Verify the references\nA missing Gmail candidate can return a handled lookup error. Incomplete or mismatched records produce unknown results. Execute 3rd Eye 02 after this workflow to refresh the report.',900);
  return g.result();
}
module.exports={buildDemo,buildSetup,buildAudit,buildSync,createBook,graph};
