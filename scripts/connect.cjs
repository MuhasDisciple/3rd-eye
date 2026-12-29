'use strict';
const fs=require('node:fs'),path=require('node:path'),{connect}=require('../src/connect.cjs');
const root=path.resolve(__dirname,'..');
const read=()=>Object.fromEntries(fs.readdirSync(path.join(root,'workflows')).filter(f=>f.endsWith('.json')).map(f=>[f,require('../workflows/'+f)]));
if(require.main===module){
  const prompt=require('node:readline/promises').createInterface({input:process.stdin,output:process.stdout});
  prompt.question('Workbook URL from 01 Setup: ').then(url=>{
    const configured=connect(read(),url);
    const folder=path.join(root,'private');
    fs.mkdirSync(folder,{recursive:true,mode:0o700});
    const dir=fs.mkdtempSync(path.join(folder,'pack-'));
    for(const [file,w] of Object.entries(configured))
      fs.writeFileSync(path.join(dir,file),JSON.stringify(w,null,2)+'\n',{mode:0o600,flag:'wx'});
    console.log('Inactive imports ready in '+dir+'. Keep these private. Connect credentials in n8n.');
  }).catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>prompt.close());
}
module.exports={read};
