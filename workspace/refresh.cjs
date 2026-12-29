'use strict';
const {readConfig,client}=require('./stripe.cjs');
const fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');

function atomicSave(file,value){
  const temp=file+'.'+randomUUID()+'.tmp';
  try{
    fs.writeFileSync(temp,JSON.stringify(value),{flag:'wx',mode:0o600});
    fs.renameSync(temp,file);
  }finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
}

// No caller-controlled route, body, key or provider ID. Only the operator's
// fixed draft can be read. A failed refresh immediately retires the old read.
async function refreshDraft(root,profile,transport){
  const file=path.join(root,'stripe.json');
  const {terms}=JSON.parse(fs.readFileSync(file,'utf8'));
  const {invoiceId:id}=terms;
  if(!/^in_[A-Za-z0-9_]{1,100}$/.test(id))throw Error('Invalid invoice identifier.');
  try{
    const get=client(readConfig(profile),transport);
    const {data,requestId,observedAt}=await get('/invoices/'+id);
    if(data.id!==id||data.object!=='invoice'||data.livemode!==false||!requestId)throw Error('Invoice identity check failed.');
    atomicSave(file,{terms,stripe:{invoice:data,observedAt,requestId}});
    return true;
  }catch{
    atomicSave(file,{terms,stripe:null,unavailableAt:new Date().toISOString()});
    return false;
  }
}
module.exports={refreshDraft,atomicSave};
