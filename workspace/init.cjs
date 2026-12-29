'use strict';
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {history}=require('./monitor.cjs');
const {build}=require('./build.cjs');

async function init(dir,ids,lookup=history){
  if(!ids.length||ids.length>100||new Set(ids).size!==ids.length||
    ids.some(id=>!/^[-A-Za-z0-9_]{1,80}$/.test(id)))throw Error('Pass 1–100 distinct workflow IDs.');
  const names=['links.json','reader.txt','ids.json','google.json','stripe.json','import'];
  if(names.some(name=>fs.existsSync(path.join(dir,name))))throw Error('Private workspace already exists. No files changed.');
  const rows=await lookup(ids);
  if(rows.length!==ids.length||rows.some((row,i)=>row.missing||row.isArchived||row.id!==ids[i]))
    throw Error('Missing or archived workflow. No files changed.');
  const links=rows.map(({id,name,versionId})=>({id,name,versionId,expectedFailure:false}));
  const local=Object.fromEntries(['gate','desk','trial','morning'].map(name=>[name,'Eye'+crypto.randomBytes(9).toString('hex')]));
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const save=(name,data)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
  save('ids',local);
  save('links',links);
  save('google',{terms:{caseId:'DEMO-1',revision:'1',invoiceRef:'in_demo',revisionToken:'REV-1',
    eventId:'demo-event',messageId:'demo-message',start:'2027-01-01T09:00:00Z',
    title:'3rd Eye fictional test',mailbox:'demo@example.com',promisedAt:'2026-12-01T00:00:00Z'},google:null});
  build(dir,local);
  return local;
}
if(require.main===module)init(path.join(__dirname,'..','private'),process.argv.slice(2)).then(local=>{
  console.log('Local workspace prepared. Keep private/ out of source control. See docs/WORKSPACE.md for optional imports.');
  console.log('Gate '+local.gate+' • Workspace '+local.desk+' • Trial '+local.trial);
}).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={init};
