'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {list,buildRecords}=require('../src/records.cjs');

const at='2026-12-29T12:00:00.000Z';
const visit={id:'visit',status:'confirmed',summary:'Site\nvisit',start:{dateTime:'2027-01-01T00:15:00+11:00'},
  attendees:[{email:'Guest@Example.org'},{email:'guest@example.org'},
    ...['self','organizer','resource'].map(key=>({[key]:true,email:key+'@example.org'}))]};
const calendar={items:[visit,{id:'day',status:'confirmed',start:{date:'2027-01-04'}},
  {status:'cancelled'},{status:'tentative'}]};
const line={id:'il_1',description:'A\0'+'b'.repeat(250),amount:1250};
const bill={id:'in_1',status:'open',currency:'usd',livemode:false,number:'INV-1',customer_name:'A\tB',
  customer_email:' Guest@Example.org ',lines:{has_more:false,data:[line]}};
const stripe={object:'list',has_more:false,data:[bill]};

test('preserves local and all-day dates, filters guests and projects only choice fields',()=>{
  assert.deepEqual(list(calendar,stripe,at),{format:'3rd-eye-records/1',at,complete:true,
    events:[{id:'visit',title:'Sitevisit',date:'2027-01-01',time:'00:15',emails:['guest@example.org']},
      {id:'day',title:'',date:'2027-01-04',time:'',emails:[]}],
    invoices:[{id:'in_1',number:'INV-1',customer:'AB',email:'guest@example.org',status:'open',
      lines:[{id:'il_1',description:'A'+'b'.repeat(199),cents:1250}]}]});
});

test('accepts either Stripe mode and omits the whole invoice for unusable lines',()=>{
  const badLines=[{amount:'25'},{amount:-1},{amount:1.5},{currency:'eur'},{invoice:'in_other'},{id:''}];
  const pages=[[],[line,line],[line,null],...badLines.map(change=>[{...line,...change}])];
  const unusable=[null,{data:[line]},...pages.map(data=>({has_more:false,data}))];
  const data=[bill,{...bill,id:'in_2',livemode:true,status:'draft',number:null},
    {...bill,id:'in_3',status:'paid'},{...bill,status:'void'},{...bill,status:'uncollectible'},{...bill,currency:'eur'},
    ...unusable.map(lines=>({...bill,lines}))];
  assert.deepEqual(list(calendar,{...stripe,data},at).invoices.map(i=>i.id),['in_1','in_2','in_3']);
});

test('reports pagination independently, including lines on filtered records',()=>{
  assert.equal(list({...calendar,nextPageToken:'more'},stripe,at).complete,false);
  assert.equal(list(calendar,{...stripe,has_more:true},at).complete,false);
  for(const status of ['open','void']){
    const partial={...bill,status,lines:{...bill.lines,has_more:true}};
    const result=list(calendar,{...stripe,data:[partial]},at);
    assert.equal(result.complete,false);
    assert.deepEqual(result.invoices,[]);
  }
});

test('distinguishes empty pages from failed or malformed reads',()=>{
  assert.deepEqual(list({items:[]},{data:[],has_more:false},at),
    {format:'3rd-eye-records/1',at,complete:true,events:[],invoices:[]});
  for(const bad of [null,{}, {...calendar,error:{}},{items:{}},{items:[null]},
    {items:[{...visit,start:{date:'2027-02-30'}}]}])
    assert.throws(()=>list(bad,stripe,at),/Calendar/);
  for(const bad of [null,{}, {...stripe,error:{}},{data:[]},{data:{},has_more:false},{...stripe,data:[{}]}])
    assert.throws(()=>list(calendar,bad,at),/Stripe/);
});

test('manual graph reads a bounded window and runs the embedded code against fictional pages',()=>{
  const workflow=buildRecords();
  assert.equal(workflow.active,false);
  const [trigger,start,events,bills,end]=workflow.nodes.filter(n=>!n.type.endsWith('.stickyNote'));
  assert.ok(trigger.type.endsWith('.manualTrigger'));
  assert.ok(workflow.nodes.every(n=>!n.credentials));
  assert.deepEqual(workflow.nodes.filter(n=>n.type.endsWith('.httpRequest')).map(n=>n.parameters.method),['GET','GET']);
  const [clock]=new Function(start.parameters.jsCode)();
  const url=new URL(new Function('$json','return '+events.parameters.url.slice(3,-2))(clock.json));
  assert.equal(url.pathname,'/calendar/v3/calendars/primary/events');
  const query=url.searchParams;
  assert.equal(query.get('singleEvents'),'true');
  assert.match(query.get('fields'),/nextPageToken/);
  assert.equal(query.get('timeMin'),clock.json.at);
  assert.equal(Date.parse(query.get('timeMax'))-Date.parse(clock.json.at),60*86400000);
  assert.equal(bills.parameters.url,'https://api.stripe.com/v1/invoices?limit=100');
  assert.equal(end.name,'Records for the promise screen');
  assert.ok(end.parameters.jsCode.includes(list.toString()));
  const run=new Function('$','$input',end.parameters.jsCode);
  const lookup=name=>({first:()=>({[start.name]:clock,[events.name]:{json:calendar}}[name])});
  assert.deepEqual(run(lookup,{first:()=>({json:stripe})}),[{json:list(calendar,stripe,clock.json.at)}]);
  assert.throws(()=>run(lookup,{first:()=>({json:{error:'failed'}})}),/Stripe/);
});
