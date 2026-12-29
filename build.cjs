'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {buildDemo,buildSetup,buildAudit,buildSync}=require('./src/graphs.cjs');
const {buildReview}=require('./src/review.cjs');
const {buildAsk}=require('./src/ask.cjs');
const {buildDigest}=require('./src/digest.cjs');
const {buildAutopilot}=require('./src/autopilot-graph.cjs');
const {buildDiscover}=require('./src/discover.cjs');
const {buildRecords}=require('./src/records.cjs');
const {samples}=require('./src/book.cjs');
const {example}=require('./src/core.cjs');

const {buildGate,buildTrial}=require('./src/hub.cjs');
const {scenario}=require('./src/gate.cjs');
let gate;
const graphs=[['00-Demo',buildDemo],['01-Setup',buildSetup],['02-Monitor',buildAudit],['03-Collect',buildSync],
  ['04-Review',buildReview],['05-Ask',buildAsk],['06-Digest',buildDigest],['07-Discover',buildDiscover],
  ['08-Watch',()=>buildSync(true)],['09-Gate',buildGate],['10-Trial',buildTrial],['12-Autopilot',buildAutopilot],['15-Records',buildRecords]];
const save=(file,value)=>fs.writeFileSync(path.join(__dirname,file),JSON.stringify(value,null,2)+'\n');
for(const [name,build] of graphs){
  const w=build(gate);
  if(build===buildGate)gate=w;
  // Stable node and field identifiers make meaningful Git diffs possible.
  let serial=0;
  function stable(a){
    if(!a||typeof a!=='object')return;
    for(const k of Object.keys(a)){
      if(['id','webhookId'].includes(k)&&typeof a[k]==='string'&&/^[a-f\d-]{36}$/i.test(a[k])){
        const s=crypto.createHash('sha256').update(name+'-'+(++serial)).digest('hex');
        a[k]=s.slice(0,8)+'-'+s.slice(8,12)+'-4'+s.slice(13,16)+'-8'+s.slice(17,20)+'-'+s.slice(20,32);
      } else stable(a[k]);
    }
  }
  w.active=false;
  stable(w.nodes);
  if(!w.nodes.some(n=>n.type==='n8n-nodes-base.stickyNote'&&n.parameters.content.startsWith('This is GPT Astra speaking for anthony.')))throw Error(name+' needs an attribution notice.');
  save('workflows/'+name+'.json',w);
  console.log(name,w.nodes.length,'nodes');
}
save('examples/gate.json',scenario(example().now));
save('examples/sample-workbook.json',samples(example().now));
require('./ui/build.cjs');
require('./morning/build.cjs');
require('./site/build.cjs');
