'use strict';
// Optional, operator-initiated self-test. n8n handles Google credentials.
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {isDeepStrictEqual}=require('node:util');
const {graph}=require('../src/graphs.cjs');
const {atomicSave}=require('./refresh.cjs');
const {evidence}=require('./proof.cjs');
const title='3rd Eye 14 | Read private Google test';
const EVENT='Read private appointment',SEARCH='Match one sent record',MAIL='Read test headers';

function buildGoogle(t){
  const safe=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{3,256}$/.test(id);
  if(![t.eventId,t.messageId,t.invoiceRef,t.revisionToken].every(safe)||
      !Number.isFinite(Date.parse(t.promisedAt)))throw Error('Check the private test identifiers and promise time.');
  const g=graph(title),base='https://gmail.googleapis.com/gmail/v1/users/me/messages';
  const search='in:sent to:me subject:"'+t.invoiceRef+'" subject:"'+t.revisionToken+'" after:'+Math.floor(Date.parse(t.promisedAt)/1000);
  g.start();
  g.http(EVENT,240,'https://www.googleapis.com/calendar/v3/calendars/primary/events/'+t.eventId+
    '?fields=id,summary,status,start(dateTime),organizer(email),attendees(responseStatus),attendeesOmitted,reminders,visibility,transparency','googleCalendarOAuth2Api','',true);
  g.http(SEARCH,480,base+'?maxResults=2&fields=messages(id),nextPageToken&q='+encodeURIComponent(search),'gmailOAuth2','',true);
  g.http(MAIL,720,base+'/'+t.messageId+'?format=metadata&metadataHeaders=To&metadataHeaders=Subject&fields=id,labelIds,internalDate,payload(headers)','gmailOAuth2','',true);
  for(const n of g.result().nodes.filter(n=>n.type.endsWith('.httpRequest'))){
    n.parameters.options.timeout=12000;
    n.parameters.options.redirect={redirect:{followRedirects:false}};
  }
  g.note('Keep private',-40,'## Manual Google test reader\nAttach Calendar to the first GET and the same Gmail credential to both remaining GETs. Save without publishing. Use workspace:google read with this workflow ID on your computer to update local evidence. No send or event changes.',940);
  return g.result();
}

// Compare the saved workflow with a fresh build. Editor layout, notes and
// assigned credential references can vary. The three fixed requests cannot.
function checkTemplate(w,t){
  const expected=buildGoogle(t);
  const reject=()=>{throw Error('Use the unchanged, unpublished reader. Attach Calendar once and the same Gmail credential twice.')};
  if(!w||!w.versionId||w.name!==title||w.active||w.activeVersionId||w.isArchived||w.settings?.errorWorkflow||Object.keys(w.pinData||{}).length||
      !isDeepStrictEqual(w.connections,expected.connections)||!Array.isArray(w.nodes))reject();
  const nodes=w.nodes.filter(n=>n.type!=='n8n-nodes-base.stickyNote');
  const wanted=expected.nodes.filter(n=>n.type!=='n8n-nodes-base.stickyNote');
  if(nodes.length!==wanted.length)reject();
  let gmail;
  for(const ref of wanted){
    const n=nodes.find(n=>n.name===ref.name);
    if(!n||n.type!==ref.type||n.typeVersion!==ref.typeVersion||n.disabled||n.retryOnFail||
       !isDeepStrictEqual(n.parameters,ref.parameters)||n.onError!==ref.onError||n.alwaysOutputData!==ref.alwaysOutputData)reject();
    const type=ref.parameters.nodeCredentialType;
    if(!type)continue;
    const cred=n.credentials?.[type]?.id;
    if(typeof cred!=='string'||!cred||Object.keys(n.credentials).length!==1)reject();
    if(type==='gmailOAuth2'){if(gmail&&gmail!==cred)reject();gmail=cred}
  }
}

function observations(t,run,observedAt){
  const node=name=>{
    const calls=run?.[name],items=calls?.[0]?.data?.main?.[0];
    if(calls?.length!==1||calls[0].error||items?.length!==1||items[0].json?.error)return null;
    return items[0].json;
  };
  const e=node(EVENT),s=node(SEARCH),m=node(MAIL);
  // The Calendar API omits the optional attendees array for a guest-free event.
  const zeroGuests=e&&!e.attendeesOmitted&&(e.attendees===undefined||Array.isArray(e.attendees)&&!e.attendees.length);
  const when=e?.start?.dateTime;
  const isSameTime=typeof when==='string'&&/(Z|[+-]\d\d:\d\d)$/.test(when)&&Date.parse(when)===Date.parse(t.start);
  const event=e?.id===t.eventId&&zeroGuests?{id:e.id,status:e.status,summary:e.summary,
    start:isSameTime?t.start:when,organizer:{email:e.organizer?.email},visibility:e.visibility,transparency:e.transparency,
    attendees:[],reminders:{use_default:e.reminders?.useDefault,overrides:e.reminders?.overrides}}:null;
  const unique=s&&!s.nextPageToken&&s.messages?.length===1&&s.messages[0]?.id===t.messageId;
  const message=unique&&m?.id===t.messageId&&Array.isArray(m.labelIds)&&Array.isArray(m.payload?.headers)?
    {id:m.id,internalDate:m.internalDate,labelIds:m.labelIds.filter(l=>['SENT','INBOX','DRAFT','TRASH','SPAM'].includes(l)),
      payload:{headers:m.payload.headers.filter(h=>/^(to|subject)$/i.test(h?.name)).map(({name,value})=>({name,value}))}}:null;
  return {observedAt,event,message,searchHits:message?[message.id]:[]};
}

function docker(args){
  try{return execFileSync('docker',args,{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:75000,maxBuffer:3*1024*1024})}
  catch{throw Error('The n8n command failed. Check Docker, the saved reader and its credentials.')}
}
// Only inspect the selected test reader. Credential secrets are in a different table.
const query=`const db=new (require('node:sqlite').DatabaseSync)('/home/node/.n8n/database.sqlite',{readOnly:true});
    const w=db.prepare('SELECT name,versionId,active,activeVersionId,isArchived,pinData,nodes,connections,settings FROM workflow_entity WHERE id=? AND name=?').get(process.argv[1],process.argv[2]);
    if(w)for(const k of ['nodes','connections','pinData','settings'])w[k]=JSON.parse(w[k]||'null');
    console.log(JSON.stringify(w||null));db.close();`;
function readWorkflow(id){
  return JSON.parse(docker(['exec','n8n','node','-e',query,id,title]));
}
function execute(id){
  const raw=docker(['exec','-e','N8N_RUNNERS_BROKER_PORT=5798','-e','N8N_PORT=5799','n8n','n8n','execute','--id='+id,'--rawOutput']);
  return parseExecution(raw);
}
function parseExecution(raw){
  const result=JSON.parse(raw.slice(raw.search(/^\{/m)));
  if(result.status!=='success'||!result.finished||result.data?.resultData?.lastNodeExecuted!==MAIL)throw Error('Reader did not finish.');
  return result.data.resultData.runData;
}

function refresh(file,id,inspect=readWorkflow,run=execute){
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(id||''))throw Error('Specify the Google reader workflow ID.');
  const before=fs.readFileSync(file,'utf8'),{terms}=JSON.parse(before);
  const reader=inspect(id);
  checkTemplate(reader,terms);
  const observedAt=new Date().toISOString();
  let google=null;
  try{
    const records=run(id),after=inspect(id);
    if(after?.versionId===reader.versionId)google=observations(terms,records,observedAt);
  }finally{
    if(fs.readFileSync(file,'utf8')!==before)throw Error('Newer local evidence exists. No overwrite.');
    atomicSave(file,{terms,google});
  }
  const {decision}=evidence({terms,google},new Date().toISOString());
  return decision.results.slice(0,3).filter(r=>r.status==='verified').length;
}

if(require.main===module){
  const dir=path.join(__dirname,'..','private'),file=path.join(dir,'google.json');
  const [action,id]=process.argv.slice(2);
  try{
    if(action==='prepare'){
      const w=buildGoogle(JSON.parse(fs.readFileSync(file,'utf8')).terms);
      fs.writeFileSync(path.join(dir,'14-Google.json'),JSON.stringify(w,null,2)+'\n',{mode:0o600,flag:'wx'});
      console.log('Created private/14-Google.json. Import a new manual workflow and connect the intended test mailbox. See docs/WORKSPACE.md.');
    }else if(action==='read'&&id){
      const count=refresh(file,id);
      console.log(count+' of 3 Google checks verified. Run 13 to include the Stripe test and workflow history.');
      if(count!==3)process.exitCode=1;
    }else throw Error('Use prepare or read WORKFLOW_ID.');
  }catch(e){
    // CLI errors can include provider payloads. Keep those out of terminal logs.
    console.error(e.code==='EEXIST'?'A private export already exists. No files changed.':
      e.code||e instanceof SyntaxError?'Check the private workspace and the saved Google reader. No success was recorded.':e.message);
    process.exitCode=1;
  }
}
module.exports={buildGoogle,checkTemplate,observations,refresh,query,parseExecution};
