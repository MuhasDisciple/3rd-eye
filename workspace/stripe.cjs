'use strict';
const fs=require('node:fs');

function readConfig(file){
  const cfg=fs.readFileSync(file,'utf8');
  const keys=[...cfg.matchAll(/^\s*test_mode_api_key\s*=\s*["']((?:rkcs|rk|sk)_test_[a-zA-Z0-9_]+)["']\s*$/gm)];
  if(keys.length!==1||/\b(?:sk|rk)_live_/.test(cfg))throw Error('Select a single test-only CLI profile.');
  return keys[0][1];
}
function client(key,transport=fetch){
  if(!/^(?:rkcs|rk|sk)_test_[a-zA-Z0-9_]{10,}$/.test(key))throw Error('Test key required.');
  return async function request(resource){
    if(!/^\/invoices\/in_[A-Za-z0-9_]{1,100}$/.test(resource))throw Error('Unsupported test resource.');
    const res=await transport('https://api.stripe.com/v1'+resource,{
      method:'GET',headers:{authorization:'Bearer '+key},signal:AbortSignal.timeout(8000),redirect:'error'});
    if(!res.ok)throw Error('Stripe read failed.');
    const data=await res.json();
    if(data.error||data.livemode!==false)throw Error('Stripe did not confirm test mode.');
    return {data,requestId:res.headers.get('request-id'),observedAt:new Date().toISOString()};
  };
}
module.exports={readConfig,client};
