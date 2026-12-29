'use strict';

// Serialized into the n8n sub-workflow. Only trusted parent workflows supply policy.
function evaluate(input, now) {
  const {caseId, revision, checks, observations} = input || {};
  const id = v => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,159}$/.test(v);
  const scalar = v => typeof v === 'boolean' || Number.isSafeInteger(v) ||
    (typeof v === 'string' && v.length <= 512 && v.trim() !== '');
  const time = v => {
    if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z$/.test(v)) return NaN;
    const ms = Date.parse(v);
    return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(v.slice(0,19)) ? ms : NaN;
  };
  const ms = time(now);
  if (!id(caseId) || !id(revision) || !Number.isFinite(ms) || !Array.isArray(checks) ||
      !checks.length || checks.length > 100 || !Array.isArray(observations) || observations.length > 200)
    throw Error('Expected caseId, revision, 1–100 checks and up to 200 observations.');
  const keys = new Set();
  for (const c of checks) {
    if (!c || ![c.key,c.source,c.record].every(id) || keys.has(c.key) || !scalar(c.expected) ||
        !Number.isInteger(c.maxAgeSeconds) || c.maxAgeSeconds < 1 || c.maxAgeSeconds > 86400)
      throw Error('Invalid or duplicate check. Specify key, source, record, expected and maxAgeSeconds.');
    keys.add(c.key);
  }
  if (observations.some(o => !o || !keys.has(o.key))) throw Error('Unexpected evidence key.');
  const results = checks.map(c => {
    const hits = observations.filter(o => o.key === c.key);
    const unknown = reason => ({key:c.key,source:c.source,record:c.record,status:'unknown',reason});
    if (hits.length !== 1) return unknown(hits.length ? 'Conflicting records' : 'Missing record');
    const o = hits[0];
    if (o.source !== c.source || o.record !== c.record || o.caseId !== caseId || o.revision !== revision)
      return unknown('Wrong source, record, case or revision');
    if (o.error != null || o.ok !== true || !id(o.proofId) || !scalar(o.actual) || typeof o.actual !== typeof c.expected)
      return unknown('Incomplete or invalid evidence');
    const age = ms - time(o.observedAt);
    if (!(age >= 0 && age <= c.maxAgeSeconds * 1000)) return unknown('Expired or invalid observation time');
    return {key:c.key,source:c.source,record:c.record,proofId:o.proofId,observedAt:o.observedAt,
      expiresAt:new Date(time(o.observedAt)+c.maxAgeSeconds*1000).toISOString(),
      expected:c.expected,actual:o.actual,status:o.actual === c.expected ? 'verified' : 'mismatch'};
  });
  const clear = results.every(r => r.status === 'verified');
  return {caseId,revision,checkedAt:now,route:clear?'clear':'review',
    validUntil:clear ? results.map(r=>r.expiresAt).sort()[0] : null,results};
}

function scenario(now) {
  const caseId='JOB-104', revision='2';
  const checks=[
    {key:'visit',source:'Calendar',record:'evt104',expected:'2026-06-12',maxAgeSeconds:900},
    {key:'fee',source:'Stripe',record:'in_104/il_104',expected:0,maxAgeSeconds:120},
    {key:'delivery',source:'Gmail',record:'in_104/REV-2',expected:true,maxAgeSeconds:300},
    {key:'finalization',source:'Billing',record:'in_104',expected:false,maxAgeSeconds:120}
  ];
  const observations=checks.flatMap(({key,source,record,expected})=>key==='delivery'?[]:[
    {caseId,revision,key,source,record,observedAt:now,ok:true,proofId:'demo-'+key,
      actual:key==='fee'?15000:key==='finalization'?true:expected}
  ]);
  return {caseId,revision,checks,observations};
}
module.exports={evaluate,scenario};
