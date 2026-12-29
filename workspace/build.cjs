'use strict';
const fs=require('node:fs'),path=require('node:path');
const {randomBytes}=require('node:crypto');
const {graph}=require('../src/graphs.cjs');
function build(dir,ids){
const target=path.join(dir,'import');
fs.mkdirSync(target,{recursive:true});
const token=path.join(dir,'reader.txt');
if(!fs.existsSync(token))fs.writeFileSync(token,randomBytes(24).toString('hex'),{flag:'wx',mode:0o600});
const secret=fs.readFileSync(token,'utf8').trim();
const save=(name,w)=>fs.writeFileSync(path.join(target,name+'.json'),JSON.stringify(w,null,2)+'\n');
const gate=structuredClone(require('../workflows/09-Gate.json'));
gate.id=ids.gate;
save('09-Gate',gate);
const g=graph('3rd Eye 11 | Connected workspace');
g.start();
g.chain('Read linked workflow history','httpRequest',4.2,260,{
  url:'http://host.docker.internal:41731/reader/'+secret,method:'GET',options:{timeout:20000}});
g.code('Select independent evidence',540,`const {at,policy,totals,workflows}=$input.first().json;
if(!Array.isArray(workflows)||workflows.length!==totals.linked||!workflows.length||
   !Number.isFinite(Date.parse(at))||Math.abs(Date.now()-Date.parse(at))>60000)
  throw Error('Incomplete or stale workspace response');
return [{json:policy}];`);
g.chain('Run 3rd Eye Gate','executeWorkflow',1.2,830,{
  source:'database',workflowId:{__rl:true,value:gate.id,mode:'id'},mode:'once',options:{waitForSubWorkflow:true}});
g.code('Review monitored runs',1120,`const r=$('Read linked workflow history').first().json;
const check=$input.first().json;
if(check.caseId!==r.policy.caseId||check.revision!==r.policy.revision||check.results.length!==r.policy.checks.length)
  throw Error('Unmatched gate receipt');
return [{json:{checkedAt:check.checkedAt,route:check.route,providerChecks:check.results,
   totals:r.totals,workflows:r.workflows,googleObserved:r.googleRead,stripeObserved:r.stripeRead,
   note:'Metadata only. Success of a run does not establish fulfillment. Provider observations expire after 30 minutes.'}}];`);
g.note('Instructions',-40,'This is GPT Astra speaking for anthony.\n\n## Run manually\nRead the current local n8n history and check the most recent provider reads. Requires the local workspace on port 41731. Open Review monitored runs for evidence. No provider writes.',750);
g.note('Keep local',750,'## Local instance only\nThe HTTP node has a private reader URL. Keep this workflow private. Delivery and invoice state are separate. A missing or expired source stays unverified.',700);
const workspace={...g.result(),id:ids.desk};
save('11-Workspace',workspace);
if(ids.morning)save('13-Morning',require('./morning-flow.cjs').buildMorning(workspace,ids.morning));
save('10-Trial',{...require('../workflows/10-Trial.json'),id:ids.trial});
}
module.exports={build};
