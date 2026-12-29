'use strict';
const {execFile}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs');
const {evidence}=require('./proof.cjs');
const dbReader=fs.readFileSync(path.join(__dirname,'read.cjs'),'utf8');
const root=path.join(__dirname,'..','private');
const readJson=name=>JSON.parse(fs.readFileSync(path.join(root,name+'.json'),'utf8'));
function history(ids){
  return new Promise((resolve,reject)=>{
    const p=execFile('docker',['exec','-i','n8n','node','-e',dbReader,JSON.stringify(ids)],
      {timeout:9000,windowsHide:true,maxBuffer:1024*1024},(err,out)=>{
        if(err)return reject(Error('n8n metadata unavailable'));
        try{resolve(JSON.parse(out))}catch{reject(Error('Invalid metadata'))}
      });
    p.stdin.end();
  });
}
function classify(w,link){
  if(!w||w.missing||w.isArchived)return 'missing';
  if(!w.last)return 'no history';
  if(w.last.status==='error')return link.expectedFailure?'test failure':'attention';
  if(w.last.status!=='success')return 'incomplete';
  if(link.versionId && w.versionId!==link.versionId)return 'changed';
  if(w.last.workflowVersionId && w.versionId!==w.last.workflowVersionId)return 'older version';
  return w.errors?'recovered':'success';
}
async function snapshot(allowOffline=false){
  const links=readJson('links');
  let rows;
  try{rows=await history(links.map(w=>w.id))}
  catch(e){if(!allowOffline)throw e;rows=null}
  const workflows=rows===null?[]:links.map(link=>{
    const w=rows.find(r=>r.id===link.id);
    return {id:link.id,name:link.name,...w,state:classify(w,link)};
  });
  const at=new Date().toISOString();
  const google=readJson('google');
  let stripeUnavailableAt=null;
  if(fs.existsSync(path.join(root,'stripe.json'))){
    const {terms,stripe,unavailableAt}=readJson('stripe');
    stripeUnavailableAt=unavailableAt||null;
    Object.assign(google.terms,{invoiceId:terms.invoiceId,lineId:terms.lineId,testCustomer:terms.testCustomer});
    google.stripe=stripe;
  }
  const {policy,decision}=evidence(google,at);
  const totals={linked:workflows.length,retained:0,successes:0,errors:0,attention:0};
  for(const w of workflows){
    totals.retained+=w.runs||0;totals.successes+=w.successes||0;totals.errors+=w.errors||0;
    if(!['recovered','success','test failure'].includes(w.state))totals.attention++;
  }
  if(!rows)Object.assign(totals,{linked:links.length,retained:null,errors:null,successes:null,attention:null});
  return {at,historyAvailable:rows!==null,workflows,totals,policy,decision,googleRead:google.google?.observedAt,stripeRead:google.stripe?.observedAt||null,stripeUnavailableAt,stripeRequest:google.stripe?.requestId||null};
}
module.exports={snapshot,classify,history};
