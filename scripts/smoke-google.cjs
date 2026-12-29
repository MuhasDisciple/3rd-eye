'use strict';
// Exercise n8n's real HTTP nodes in an isolated container with synthetic
// responses. Only the disposable copy points at the local fixture server.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict');
const {query,buildGoogle,checkTemplate,parseExecution,refresh}=require('../workspace/google.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'third-eye-reader-'));
const terms={caseId:'Example',revision:'1',invoiceRef:'in_trial',revisionToken:'REV-3',eventId:'sample1',
  messageId:'test123',title:'3rd Eye test',mailbox:'owner@example.com',start:'2027-01-01T10:00:00Z',
  promisedAt:new Date(Date.now()-120000).toISOString()};
const write=(file,data)=>fs.writeFileSync(path.join(dir,file),typeof data==='string'?data:JSON.stringify(data));
try{
  const fixed={...buildGoogle(terms),id:'thirdEyeReader01'};
  for(const n of fixed.nodes.filter(n=>n.type.endsWith('.httpRequest'))){
    const type=n.parameters.nodeCredentialType;
    n.credentials={[type]:{id:'fake'+type,name:'Offline fixture'}};
  }
  write('fixed.json',fixed);
  const mock=structuredClone(fixed);mock.id='thirdEyeReader02';mock.name+=' mock';
  for(const n of mock.nodes.filter(n=>n.type.endsWith('.httpRequest'))){
    delete n.credentials;delete n.parameters.nodeCredentialType;n.parameters.authentication='none';
    const u=new URL(n.parameters.url);
    n.parameters.url='http://127.0.0.1:40971'+u.pathname+u.search;
  }
  write('mock.json',mock);
  write('read.cjs','process.argv.shift();\n'+query);
  write('serve.cjs',`
const t=${JSON.stringify(terms)};
require('node:http').createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1:40971');
  let data={error:'Unexpected request'};
  if(req.method==='GET'&&u.pathname.endsWith('/events/'+t.eventId))data={id:t.eventId,summary:t.title,status:'confirmed',
    organizer:{email:t.mailbox},visibility:'private',transparency:'transparent',start:{dateTime:t.start},reminders:{useDefault:false}};
  if(req.method==='GET'&&u.pathname.endsWith('/messages')&&u.searchParams.get('q')?.includes(t.revisionToken))data={messages:[{id:t.messageId}]};
  if(req.method==='GET'&&u.pathname.endsWith('/messages/'+t.messageId)&&u.searchParams.get('format')==='metadata'&&
    u.searchParams.getAll('metadataHeaders').join(',')==='To,Subject')data={id:t.messageId,labelIds:['SENT','INBOX'],
    internalDate:String(Date.parse(t.promisedAt)+1000),payload:{headers:[{name:'Subject',value:t.invoiceRef+' '+t.revisionToken},{name:'To',value:t.mailbox}]}};
  res.writeHead(data.error?400:200,{'Content-Type':'application/json'});res.end(JSON.stringify(data));
}).listen(40971,'127.0.0.1');`);
  const cmd='node /fixtures/serve.cjs & n8n import:workflow --separate --input=/fixtures/ && echo BEGIN_READER && '+
    'node /fixtures/read.cjs '+fixed.id+' "'+fixed.name+'" && echo BEGIN_RESULT && n8n execute --id='+mock.id+' --rawOutput';
  const p=spawnSync('docker',['run','--rm','--pull=never','--network','none','-e','N8N_DIAGNOSTICS_ENABLED=false',
    '-e','N8N_VERSION_NOTIFICATIONS_ENABLED=false','-v',dir+':/fixtures:ro','--entrypoint','sh',process.env.N8N_IMAGE||'n8nio/n8n','-c',cmd],
    {encoding:'utf8',maxBuffer:5*1024*1024,windowsHide:true});
  if(p.error)throw p.error;
  if(p.status!==0)throw Error((p.stdout+p.stderr).slice(-1300));
  const [meta,output]=p.stdout.split('BEGIN_READER\n')[1].split('BEGIN_RESULT\n');
  const original=JSON.parse(meta);checkTemplate(original,terms);
  const run=parseExecution(output);
  write('google.json',{terms,google:null});
  assert.equal(refresh(path.join(dir,'google.json'),fixed.id,()=>original,()=>run),3);
  console.log('Manual Google reader passed structural checks and three simulated reads in isolated n8n.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
