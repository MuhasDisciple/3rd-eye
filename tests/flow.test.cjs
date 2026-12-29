'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {samples,schema,changes,binding,values}=require('../src/book.cjs');
const {audit}=require('../src/audit.cjs');
const {requests,collect}=require('../src/sync.cjs');
const {example}=require('../src/core.cjs');
const dir=path.join(__dirname,'..','workflows');
const read=file=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
const byId=id=>read(fs.readdirSync(dir).find(n=>n.startsWith(id+'-')));
const now=example().now;
const execute=(w,label,arr,history={})=>{
  const code=w.nodes.find(n=>n.name===label).parameters.jsCode;
  const scope=x=>({first:()=>({json:x[0]}),all:()=>x.map(json=>({json}))});
  return new Function('$input','$',code)(scope(arr),key=>scope(history[key])).map(r=>r.json);
};
test('All thirteen exports are inactive, reachable and free of credential bindings',()=>{
  const items=fs.readdirSync(dir).filter(n=>n.endsWith('.json'));
  assert.equal(items.length,13);
  for(const file of items){
    const w=read(file), names=new Set(w.nodes.map(n=>n.name));
    assert.equal(names.size,w.nodes.length);
    assert.equal(w.active,false);
    assert.ok(w.nodes.some(n=>n.parameters.content?.startsWith('This is GPT Astra speaking for anthony.')));
    const queue=w.nodes.filter(n=>/Trigger$/.test(n.type)).map(n=>n.name),seen=new Set();
    while(queue.length){
      const key=queue.pop();
      assert.ok(names.has(key),key);
      if(seen.has(key))continue;
      seen.add(key);
      for(const link of w.connections[key]?.main.flat()||[])queue.push(link.node);
    }
    for(const node of w.nodes){
      assert.ok(node.type.endsWith('.stickyNote')||seen.has(node.name),node.name);
      assert.equal(node.credentials,undefined);
      if(node.parameters.jsCode)new Function('$input','$',node.parameters.jsCode);
    }
  }
});
test('Zero-credential simulation produces five independent risks from five external formats',()=>{
  const w=byId('00');let items=[{}];
  for(const node of w.nodes.filter(n=>n.type.endsWith('.code')))items=execute(w,node.name,items);
  assert.equal(items[0].risks.length,5);assert.equal(items[0].source_formats.length,5);
  assert.equal(items[0].ordinary_adjustments,1);assert.equal(items[0].duplicate_adjustments,0);
  assert.equal(items[0].remaining_on_original_promise[0].key,'delivery');
});
test('Create and round-trip the Sheets layout through the actual monitor node code',()=>{
  const layout=execute(byId('01'),'Prepare the workbook',[{}])[0];
  const valueRanges=layout.sheets.map(s=>({values:s.data[0].rowData.map(r=>r.values.map(c=>c.userEnteredValue.stringValue))}));
  const w=byId('02');
  assert.equal(layout.sheets.length,10);
  assert.deepEqual(layout.sheets.map(s=>s.properties.title),Object.keys(schema()));
  const first=execute(w,'Evaluate commitments',[{valueRanges}])[0];
  assert.equal(first.Alerts.length,5);assert.equal(first.Memory.length,7);
  assert.ok(first.Alerts.some(a=>a.issue.includes('Draft invoice risk')));
  const batch=execute(w,'Prepare current records',[first],{'Read workbook':[{valueRanges}]})[0];
  assert.equal(batch.valueInputOption,'RAW');
  assert.deepEqual(batch.data.map(d=>d.range.split('!')[0]),['Findings','Alerts','Memory','Health']);
  const history=valueRanges[3].values;
  assert.deepEqual(first.Findings.map(r=>r.revision),history.slice(1).map(r=>r[8]));
  valueRanges[0].values[0][0]='changed';
  assert.throws(()=>execute(w,'Evaluate commitments',[{valueRanges}]),/header/);
});
test('Confirmed review attaches only to one exact revision and cannot suppress a different amount',()=>{
  const b=samples(now);const first=audit(b,now);Object.assign(b,first);
  const fee=first.Alerts.find(a=>a.finding_id.endsWith(':fee'));
  b.Reviews=[{...fee,decision:'acknowledge'}];
  const second=audit(b,'2026-06-11T13:01:00Z');
  assert.equal(second.Alerts.filter(a=>a.review==='acknowledge').length,1);
  const obs=JSON.parse(b.Evidence[0].snapshot_json);obs.fee.cents=10000;
  b.Evidence[0].snapshot_json=JSON.stringify(obs);
  const updated=audit(b,'2026-06-11T13:02:00Z').Alerts.find(a=>a.finding_id===fee.finding_id);
  assert.notEqual(updated.revision,fee.revision);assert.equal(updated.review,'none');
});
test('Live evidence is tied to one job and revision. No evidence never implies successful delivery.',()=>{
  const b=samples(now);b.Jobs=b.Jobs.slice(0,1);b.Imports=[];
  const job=b.Jobs[0];job.mode='live';
  assert.ok(audit(b,now).Findings.every(r=>r.status==='unknown'));
  const row=json=>[{json}];
  const inv={id:job.invoice_id,status:'draft',currency:'usd',customer_email:job.customer_email,lines:{has_more:false,data:[{id:job.fee_line_id,amount:15000}]},auto_advance:true,automatically_finalizes_at:Date.parse(now)/1000+1800};
  const got=collect(requests(b),row({id:job.event_id,attendees:[{email:job.customer_email}],start:{date:job.expected_date},status:'confirmed'}),row(inv),row({}),row({}),now);
  assert.equal(got[0].binding,binding(job));
  b.Evidence=got;
  const live=audit(b,now);
  assert.deepEqual(live.Findings.map(r=>r.status),['verified','mismatch','unknown','mismatch']);
  assert.ok(live.Alerts.some(r=>r.issue.includes('Scheduled finalization')));
  assert.ok(audit(b,'2026-06-11T13:31:00Z').Findings.every(r=>r.status==='unknown'));
  job.customer_email='different@example.com';
  assert.ok(audit(b,now).Findings.every(r=>r.status==='unknown'));
  assert.throws(()=>collect(requests(b),[],row(inv),row({}),row({}),now),/Mismatched/);
});
test('Disabling the source removes its memory and review flag. Superseded output cells are blanked.',()=>{
  const b=samples(now);Object.assign(b,audit(b,now));
  b.Imports.find(r=>r.source==='the_machine').enabled='no';
  const updated=audit(b,now);
  assert.equal(updated.Memory.length,6);assert.equal(updated.Alerts.length,4);
  assert.ok(changes(b,updated).data.find(r=>r.range.startsWith('Memory!')).values.at(-1).every(s=>s===''));
  assert.throws(()=>changes(b,{Jobs:[]}));
  assert.throws(()=>changes(b,{Alerts:Array(1000).fill({})}));
});
test('Malformed exports are isolated. Missing identities, conflicting contracts and duplicate evidence stop publication.',()=>{
  const b=samples(now);b.Imports[0].payload_json='{';
  const snapshot=audit(b,now);
  assert.equal(snapshot.Findings.filter(r=>r.check==='fee').length,1);
  assert.ok(snapshot.Alerts.some(r=>r.issue.includes('could not be read')));
  b.Imports.push(b.Imports[1]);
  assert.throws(()=>audit(b,now),/Duplicate/);
  b.Jobs.push(b.Jobs[0]);assert.throws(()=>audit(b,now),/Duplicate job/);
});
test('Collector export consumes matched items, preserves the demo and publishes only evidence',()=>{
  const w=byId('03'),book=samples(now);
  book.Jobs[0].mode='live';
  const raw={valueRanges:Object.entries(schema()).map(([k,h])=>({values:[h,...values(k,book[k]||[])]}))};
  const selections=execute(w,'Select live jobs',[raw]);assert.equal(selections.length,1);
  const batch=execute(w,'Compare exact references',[{error:true}],{'Read workbook':[raw],'Select live jobs':selections,'Check visit':[{}],'Check invoice':[{}],'Find sent record':[{}]})[0];
  assert.equal(batch.data.length,1);assert.ok(batch.data[0].range.startsWith('Evidence!'));
  const row=JSON.parse(batch.data[0].values[0][3]);
  assert.equal(row.delivery,null);assert.equal(row.fee,null);assert.equal(row.visit,null);
});
