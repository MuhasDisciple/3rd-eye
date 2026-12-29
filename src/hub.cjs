'use strict';
const {schema,binding,tables,values,changes}=require('./book.cjs');
const {adapt}=require('./adapter.cjs');
const {collect,combineEvidence}=require('./sync.cjs');
const {prepareDigest}=require('./digest.cjs');
const {briefing}=require('./brief.cjs');
const {morning}=require('./morning.cjs');
const {compare}=require('./compare.cjs');
const {scenario,evaluate}=require('./gate.cjs');

function report(book,results,at) {
  const cases=book.Jobs.filter(j=>['sample','live'].includes(j.mode)).map(j=>{
    const findings=results.Findings.filter(f=>f.job_id===j.job_id).map(f=>{
      const a=results.Alerts.find(a=>a.finding_id===f.finding_id);
      return {...f,priority:a?.priority||'',next:a?.next_step||'',review:a?.review||'none'};
    });
    const fee=findings.find(f=>f.check==='fee');
    return {id:j.job_id,mode:j.mode,customer:j.customer,owner:j.owner,promise:j.promise,source:j.source,
      findings,memory:results.Memory.filter(m=>m.job_id===j.job_id&&m.source!=='terms'),
      exposure:fee?.status==='mismatch'?Number(j.fee_cents):0};
  });
  return {format:'3rd-eye/1',at,cases,events:compare(book.Findings,results.Findings)};
}

function extend(g,{rules,serial,signature}) {
  g.code('Match provider records',2020,serial(schema,binding,adapt,collect)+
    'const get=name=>$(name).all(), selected=get("Select live jobs");\n'+
    'const rows=collect(selected,get("Check visit"),get("Check invoice"),get("Find sent record"),$input.all(),selected[0].json.started);\n'+
    'return [{json:{rows}}];');
  const read=g.result().nodes.find(n=>n.name==='Read workbook');
  g.http('Recheck workbook',2245,read.parameters.url.replace('$json.id', "$('Validate workbook').first().json.id"));
  g.code('Reconcile and audit',2470,rules+serial(tables,combineEvidence,values,changes,compare,report,briefing)+`
const before=tables($("Read workbook").first().json);
const book=tables($input.first().json);
for(const tab of ['Jobs','Evidence','Findings','Alerts','Memory','Health']){
  if(JSON.stringify(before[tab])!==JSON.stringify(book[tab]))
    throw Error('Workbook changed during collection. No audit written. Rerun Watch.');
}
const update=combineEvidence(book,$('Match provider records').first().json.rows);
const at=new Date().toISOString();
const results=audit({...book,...update},at);
const snapshot=report(book,results,at);
const brief=briefing(snapshot);
results.Health[0].instructions=brief.text;
return [{json:{batch:changes(book,{...update,...results}),snapshot:{...snapshot,brief:brief.text},alerts:results.Alerts,notices:book.Notices}}];`);
  g.code('Prepare batch',2695,'return [{json:$input.first().json.batch}];');
  g.update('Publish observations and findings',2920);
  g.code('Review report',3145,serial(prepareDigest,morning)+`
const state=$('Reconcile and audit').first().json;
const written=$input.first().json;
if(written.spreadsheetId!==$('Validate workbook').first().json.id ||
   written.responses?.length!==state.batch.data.length || !written.totalUpdatedCells)
  throw Error('Unconfirmed write. Inspect the workbook before retrying.');
const scope=rows=>({all:()=>rows.map(json=>({json})),first:()=>({json:rows[0]})});
const digest=prepareDigest(scope(state.alerts),name=>scope(name==='Read notices'?state.notices:[{enableSending:false}]))[0].json;
const briefing=morning(state.snapshot,new Date().toISOString());
return [{json:{...state.snapshot,digest,briefing}}];`);
  g.note('Configure',-55,signature+'\n\n## 3rd Eye • Watch\nUse the workbook created by 01. Set Workbook and attach Sheets to the three spreadsheet requests. Use this instead of scheduling 02 and 03. Run one writer at a time.',825);
  g.note('Evidence',810,'## Read-only provider checks\nUse Calendar, Stripe Header Auth and Gmail test credentials. Requires 1–20 live jobs with an appointment or invoice. Other active jobs are audited without polling. Partial provider results remain unknown.',830);
  g.note('Review',1680,'## One batch per scan\nThe second read checks for concurrent edits. 04 records decisions and 05 searches the same workbook. 07 proposes terms for human approval. The report previews 06 with sending disabled.',830);
  g.note('Dashboard',2550,'## Inspect the outcome\nRead the live brief in Health E2. For evidence, save the Review report JSON and open it in the morning brief or 3rd Eye. Treat the file as sensitive. Refresh before acting. No invoice hold or customer email is issued.',800);
  return {...g.result(),name:'3rd Eye 08 | Watch and reconcile'};
}

function buildGate() {
  const {graph}=require('./graphs.cjs');
  const g=graph('3rd Eye 09 | Check evidence from any workflow');
  g.chain('From another workflow','executeWorkflowTrigger',1.1,0,{inputSource:'passthrough'});
  g.code('Decide route',340,evaluate.toString()+`
const now=new Date().toISOString();
return $input.all().map(({json},i)=>({json:evaluate(json,now),pairedItem:{item:i}}));`);
  g.note('Instructions',-55,'This is GPT Astra speaking for anthony.\n\n## Called by a trusted parent\nUse Execute Sub-workflow and wait for completion. Pass independent observations and trusted rules. See docs/CONNECT.md. Run 10 to try this without credentials.',680);
  return g.result();
}

function buildTrial(gate) {
  const {graph}=require('./graphs.cjs');
  const g=graph('3rd Eye 10 | Rehearse a connected workflow');
  g.start();
  g.code('Read fictional systems',225,scenario.toString()+'\nreturn [{json:scenario(new Date().toISOString())}];');
  const call=(name,x)=>g.chain(name,'executeWorkflow',1.2,x,{
    source:'parameter',workflowJson:JSON.stringify(gate),mode:'once',options:{waitForSubWorkflow:true}
  });
  call('Check before action',460);
  g.code('Simulate a billing correction',700,`
const first=$input.first().json;
if(first.route!=='review')throw Error('Unexpected initial decision');
const input=$('Read fictional systems').first().json;
const observations=input.observations.map(o=>o.key==='visit'?o:{
  ...o,proofId:'recheck-'+o.key,actual:o.key==='fee'?0:false,observedAt:new Date().toISOString()
});
return [{json:{...input,observations}}];`);
  call('Verify billing again',960);
  g.code('Simulate sent evidence',1200,`
const second=$input.first().json;
if(second.route!=='review'||second.results.find(r=>r.key==='delivery').status!=='unknown')
  throw Error('The send must stay unverified');
const input=$('Simulate a billing correction').first().json;
const {caseId,revision}=input;
return [{json:{...input,observations:[...input.observations,{
  caseId,revision,source:'Gmail',key:'delivery',record:'in_104/REV-2',ok:true,actual:true,
  proofId:'demo-message',observedAt:new Date().toISOString()
}]}}];`);
  call('Verify all four checks',1450);
  g.code('Inspect decisions',1690,`
const stages=[$('Check before action').first().json,$('Verify billing again').first().json,$input.first().json];
if(stages[2].route!=='clear')throw Error('Expected complete fictional evidence');
return [{json:{simulation:true,providerWrites:0,routes:stages.map(s=>s.route),stages}}];`);
  g.note('Run this example',-55,'This is GPT Astra speaking for anthony.\n\n## Execute workflow • fictional records only\nEach sub-workflow call embeds workflow 09. No credentials required. Open Inspect decisions to compare evidence across three reads.',790);
  g.note('Expected outcome',800,'## Review → review → clear\nFixing the draft leaves delivery unknown. Only a separate sent record clears that check. The gate makes no external change. Connect your own reads following docs/CONNECT.md.',950);
  return g.result();
}
module.exports={extend,buildGate,buildTrial,report};
