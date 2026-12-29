'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('Project guides preserve attribution, except the shared README and brief guide, and resolve local document, asset and workflow links',()=>{
  const guides=fs.readdirSync(path.join(root,'docs')).filter(f=>f.endsWith('.md')).map(f=>'docs/'+f);
  for(const file of ['AGENTS.md','README.md',...guides]){
    const body=read(file);
    if(!['README.md','docs/MORNING.md'].includes(file))assert.equal(body.split(/\r?\n/)[0],'This is GPT Astra speaking for anthony.',file);
    for(const [,target] of body.matchAll(/\]\(([^)]+)\)/g)){
      if(/^(?:[a-z]+:|#)/i.test(target))continue;
      const local=path.resolve(root,path.dirname(file),decodeURIComponent(target.split('#')[0]));
      assert.ok(fs.existsSync(local),file+' references a missing path: '+target);
    }
  }
});

test('The README workflow table covers every distributed export exactly once',()=>{
  const links=[...read('README.md').matchAll(/^\| \[[^\]]+\]\(workflows\/([^)]+\.json)\)/gm)].map(m=>m[1]);
  const files=fs.readdirSync(path.join(root,'workflows')).filter(f=>f.endsWith('.json'));
  assert.deepEqual(links.sort(),files.sort());
});
