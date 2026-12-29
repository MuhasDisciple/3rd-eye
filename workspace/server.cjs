'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {snapshot}=require('./monitor.cjs');
const {refreshDraft}=require('./refresh.cjs');
const profile=process.env.THIRD_EYE_STRIPE_CONFIG;
const privateDir=path.join(__dirname,'..','private');
const port=41731,host='127.0.0.1:'+port;
const ids=JSON.parse(fs.readFileSync(path.join(privateDir,'ids.json'),'utf8'));
if(!Object.values(ids).every(id=>/^[a-zA-Z0-9_-]{1,80}$/.test(id)))throw Error('Invalid local workflow IDs.');
const secret=fs.readFileSync(path.join(privateDir,'reader.txt'),'utf8').trim();
if(!/^[a-f0-9]{48}$/.test(secret))throw Error('Missing private route.');
const assets=new Map([['/','index.html'],['/workspace.js','workspace.js'],['/style.css','style.css'],['/offline','../3rd-Eye.html'],['/morning','../Third-Eye-Morning.html']]);
let stripeInFlight=null,lastRefresh=0;
async function reread(){
  if(!profile)return;
  if(stripeInFlight)return stripeInFlight;
  if(Date.now()-lastRefresh<5000)return;
  stripeInFlight=refreshDraft(privateDir,profile).finally(()=>{lastRefresh=Date.now();stripeInFlight=null});
  return stripeInFlight;
}
let pending=null;
function latest(){
  if(!pending)pending=snapshot(true).finally(()=>{pending=null});
  return pending;
}
const server=http.createServer(async(req,res)=>{
  const send=(code,value,mime='text/plain')=>{
    res.writeHead(code,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
      'Content-Security-Policy':req.url==='/morning'?"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'":req.url==='/offline'?"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'":
        "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
    res.end(value);
  };
  if(req.method!=='GET')return send(405,'GET only');
  const internal=req.headers.host==='host.docker.internal:'+port && req.url==='/reader/'+secret;
  if(!internal&&req.headers.host!==host)return send(403,'Local access only');
  if(req.headers.origin && req.headers.origin!=='http://'+host)return send(403,'Cross-origin access denied');
  if(req.headers['sec-fetch-site']==='cross-site' && req.url!=='/')return send(403,'Cross-site access denied');
  try{
    if(internal||req.url==='/snapshot'){
      if(!internal&&req.headers['x-3rd-eye']!=='workspace')return send(403,'Use the local workspace');
      if(internal)await reread();
      const result=internal?await snapshot():{...await latest()};
      if(!internal){
        delete result.policy;result.ids=ids;
        const trial=path.join(privateDir,'trial.json');
        if(fs.existsSync(trial))result.trial=JSON.parse(fs.readFileSync(trial,'utf8'));
      }
      return send(200,JSON.stringify(result),'application/json');
    }
    if(assets.has(req.url)){
      const file=assets.get(req.url);
      return send(200,fs.readFileSync(path.join(__dirname,file)),file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
    }
    return send(404,'Not found');
  }catch{return send(503,'Workspace unavailable. Check Docker, n8n and the private inputs.')}
});
server.listen(port,'127.0.0.1',()=>console.log('3rd Eye workspace ready at http://'+host));
