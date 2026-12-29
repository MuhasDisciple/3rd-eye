'use strict';

// Shared by the offline installer and CLI. Credentials are attached in n8n only.
function connect(workflows,url) {
  const match=String(url||'').trim().match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,160})(?:[/?#]|$)/);
  if(!match)throw Error('Use the Google Sheets URL returned by 01 Setup.');
  const clean='https://docs.google.com/spreadsheets/d/'+match[1];
  const out=JSON.parse(JSON.stringify(workflows));
  for(const workflow of Object.values(out)){
    workflow.active=false;
    for(const node of workflow.nodes){
      if(node.credentials)throw Error('Use unbound templates only.');
      for(const field of node.parameters.assignments?.assignments||[]){
        if(field.name==='spreadsheetUrl')field.value=clean;
        if(field.name==='enableSending'||field.name==='enableAI')field.value=false;
      }
    }
  }
  return out;
}
module.exports={connect};
