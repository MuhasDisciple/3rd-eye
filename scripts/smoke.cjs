'use strict';
// Import into a disposable, offline n8n instance. Never use the operator's database.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict');
const {read}=require('./connect.cjs');
const {schema,samples,values}=require('../src/book.cjs');
const {connect}=require('../src/connect.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'third-eye-'));
const id='fictionalWorkbook104';
function mockWatch(w){
  const book=samples(new Date().toISOString());
  book.Imports=[];book.Evidence=[];book.Jobs.length=1;
  const j=book.Jobs[0];j.mode='live';
  const workbook={valueRanges:Object.entries(schema()).map(([tab,h])=>({values:[h,...values(tab,book[tab]||[])]}))};
  const fixtures={
    'Read workbook':workbook,'Recheck workbook':workbook,
    'Check visit':{id:j.event_id,status:'confirmed',attendees:[{email:j.customer_email}],start:{date:j.expected_date}},
    'Check invoice':{id:j.invoice_id,status:'draft',currency:'usd',customer_email:j.customer_email,auto_advance:true,
      automatically_finalizes_at:Math.floor(Date.now()/1000)+900,lines:{has_more:false,data:[{id:j.fee_line_id,amount:15000}]}},
    'Find sent record':{},'Read candidate headers':{error:'missing'},
    'Publish observations and findings':{spreadsheetId:id,responses:[{},{},{},{},{}],totalUpdatedCells:132}
  };
  w.nodes=w.nodes.filter(n=>!n.type.endsWith('.scheduleTrigger'));
  delete w.connections['Scheduled check'];
  for(const n of w.nodes)if(n.type.endsWith('.httpRequest')){
    assert.ok(fixtures[n.name]);
    n.type='n8n-nodes-base.code';n.typeVersion=2;
    n.parameters={mode:'runOnceForAllItems',language:'javaScript',jsCode:'return [{json:'+JSON.stringify(fixtures[n.name])+'}];'};
    delete n.onError;delete n.alwaysOutputData;
  }
  return w;
}
try{
  const flows=read();
  for(const [file,w] of Object.entries(flows)){
    w.id='thirdEyeSmoke0'+file.slice(0,2);
    fs.writeFileSync(path.join(dir,file),JSON.stringify(w));
  }
  const mock=mockWatch(connect(flows,'https://docs.google.com/spreadsheets/d/'+id)['08-Watch.json']);
  mock.id='thirdEyeMock0008';mock.name='Watch test • simulated HTTP';
  fs.writeFileSync(path.join(dir,'mock.json'),JSON.stringify(mock));
  const ids=['thirdEyeSmoke000','thirdEyeSmoke010',mock.id];
  const cmd=['n8n import:workflow --separate --input=/fixtures/',...ids.map(id=>'n8n execute --id='+id+' --rawOutput')].join(' && ');
  const result=spawnSync('docker',['run','--rm','--pull=never','--network','none','-e','N8N_DIAGNOSTICS_ENABLED=false',
    '-e','N8N_VERSION_NOTIFICATIONS_ENABLED=false','-v',dir+':/fixtures:ro','--entrypoint','sh',process.env.N8N_IMAGE||'n8nio/n8n','-c',cmd],
    {encoding:'utf8',maxBuffer:32*1024*1024});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error((result.stdout+result.stderr).slice(-2200));
  assert.ok(result.stdout.includes('Successfully imported 14 workflows'));
  assert.ok(/"briefing":\s*\{/.test(result.stdout));
  assert.ok(/"duplicate_adjustments":\s*0/.test(result.stdout));
  assert.ok(/"routes":\s*\[\s*"review",\s*"review",\s*"clear"\s*\]/.test(result.stdout));
  assert.ok(/"format":\s*"3rd-eye\/1"/.test(result.stdout));
  assert.ok(/"finding_id":\s*"JOB-104:finalization"/.test(result.stdout));
  console.log('Imported 13 inactive workflows and a test copy. Demo, connected trial and simulated Watch passed.');
}finally{
  fs.rmSync(dir,{recursive:true,force:true});
}
