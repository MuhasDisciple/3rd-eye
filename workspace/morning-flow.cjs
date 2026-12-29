'use strict';
// Personal, manual-only edition of the local scan. Uses the existing Gate and
// private reader, never executes the operator's business workflows.
const {morning}=require('../src/morning.cjs');
function buildMorning(workspace,id,owner=''){
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(id)||workspace.id===id)throw Error('Use a fresh workflow ID.');
  const w=structuredClone(workspace);
  const label='Review monitored runs',title='Read morning brief';
  if(w.active||w.nodes.some(n=>n.type.endsWith('Trigger')&&!n.type.endsWith('.manualTrigger'))||
    !w.nodes.some(n=>n.name===label&&n.type.endsWith('.code'))||w.connections[label])throw Error('Use a clean manual workspace export.');
  w.id=id;w.name='3rd Eye 13 | Morning brief';
  w.nodes.push({name:title,type:'n8n-nodes-base.code',typeVersion:2,
    id:'c3379796-5800-4620-b9ee-81a8da1daa2e',position:[1420,0],parameters:{
      mode:'runOnceForAllItems',language:'javaScript',jsCode:morning.toString()+`
const snapshot=$('Read linked workflow history').first().json;
const decision=$('Run 3rd Eye Gate').first().json;
const run=$input.first().json;
if(run.route!==decision.route||run.checkedAt!==decision.checkedAt)throw Error('Gate result changed. Refresh.');
const briefing=morning({...snapshot,decision},new Date().toISOString(),${JSON.stringify(owner)});
return [{json:{briefing,run}}];`}});
  w.connections[label]={main:[[{node:title,type:'main',index:0}]]};
  w.nodes.push({name:'About this brief',id:'be4fb3cf-5cff-4cc7-8063-719906a00425',type:'n8n-nodes-base.stickyNote',typeVersion:1,
    position:[1450,-312],parameters:{content:'## Your morning brief\nRun manually. Open Read morning brief for ranked items, drafts, verified records and limits. No delivery nodes or schedule. Keep this export private.',width:530,height:244,color:4}});
  return w;
}
module.exports={buildMorning};
