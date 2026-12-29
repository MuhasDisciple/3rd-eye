'use strict';
// Execute the built offline script with minimal document doubles. Layout requires a browser.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../3rd-Eye.html'),'utf8');
function dashboard(){
  const nodes=new Map();
  const make=id=>({id,hidden:false,value:'',innerHTML:'',textContent:'',click(){this.onclick()},focus(){},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]}});
  for(const [,id] of html.split('<script>')[0].matchAll(/ id="([^"]+)"/g)){
    assert.ok(!nodes.has(id));nodes.set(id,make(id));
  }
  const get=id=>nodes.get(id);
  const document={
    addEventListener(){},
    querySelectorAll:s=>s==='section'?['brief','inbox','changes','setup','gate'].map(get):[],
    getElementById(id){
      if(!get(id)&&[...nodes.values()].some(n=>n.innerHTML.includes('id="'+id+'"')))nodes.set(id,make(id));
      return get(id);
    }
  };
  const context=vm.createContext({document,window:{scrollTo(){}},setInterval(){}});
  vm.runInContext(html.split('<script>')[1].split('</script>')[0],context);
  return {get,report:()=>JSON.parse(vm.runInContext('JSON.stringify(data)',context)),
    load:r=>get('upload').onchange({target:{files:[{size:99,text:async()=>JSON.stringify(r)}]}})};
}
test('The offline script opens on a grouped brief and supports independent demo rechecks',()=>{
  const {get}=dashboard();
  assert.equal(get('brief').hidden,false);assert.equal(get('inbox').hidden,true);
  assert.equal(get('headline').textContent,'2 jobs need review.');
  assert.match(get('priorities').innerHTML,/\$150 remains on the draft/);
  assert.match(get('priorities').innerHTML,/15 minutes/);
  get('recheck').click();
  assert.match(get('wins').textContent,/prevented a duplicate adjustment/);
  assert.match(get('priorities').innerHTML,/Dispatch of the revised invoice remains unverified/);
  get('recheck').click();
  assert.match(get('wins').textContent,/Sent record/);
  assert.equal(get('headline').textContent,'1 job needs review.');
  assert.match(get('priorities').innerHTML,/No invoice has been linked/);
  get('recheck').click();
  assert.match(get('headline').textContent,/All listed checks were verified/);
  assert.match(get('wins').textContent,/Invoice link/);
  assert.match(get('proved').innerHTML,/Payment remains a separate check/);
  assert.doesNotMatch(get('priorities').innerHTML,/Team note/);
});
test('Imported snapshots show stale warnings, escape labels and ignore supplied summary text',async()=>{
  const {get,load,report}=dashboard();
  const r=report();r.at='2000-01-01T00:00:00Z';r.brief='FAKE ALL CLEAR';
  r.cases[0].owner='</textarea><img src=x>';
  await load(r);
  assert.match(get('caution').textContent,/Stale/);
  assert.doesNotMatch(get('priorities').innerHTML,/<img|FAKE ALL CLEAR|Simulate staff correction/);
  assert.match(get('priorities').innerHTML,/&lt;img/);
  r.cases.push(r.cases[0]);
  await load(r);
  assert.match(get('error').textContent,/Duplicate job/);
  get('restart').click();assert.equal(get('warning').hidden,true);
});
