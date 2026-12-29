'use strict';

// Compare consecutive published views. A disappearing row never proves fulfillment.
function compare(before,after) {
  const previous=new Map(),events=[];
  for(const row of before||[]){
    if(!row.finding_id||row.active!=='yes')continue;
    if(previous.has(row.finding_id))throw Error('Ambiguous prior finding.');
    previous.set(row.finding_id,row);
  }
  const terms=r=>r.evidence?.match(/^Terms ([A-Za-z0-9_-]+) \/ (live|sample) \/ /)?.[0];
  function add(kind,old,current) {
    const row=current||old;
    events.push({kind,job:row.job_id,customer:row.customer,owner:row.owner,id:row.finding_id,
      from:old?.status||'',to:current?.status||'',before:old?.evidence||'',after:current?.evidence||'',
      observedAt:current?.observed_at||'',priorAt:old?.observed_at||''});
  }
  for(const row of after){
    const old=previous.get(row.finding_id);
    previous.delete(row.finding_id);
    if(!old){add('added',null,row);continue}
    if(!terms(old)||terms(old)!==terms(row)||old.customer!==row.customer||old.job_id!==row.job_id||old.check!==row.check){
      add('replaced',old,row);continue;
    }
    if(row.status===old.status&&old.revision===row.revision)continue;
    if(row.status===old.status){add('updated',old,row);continue}
    if(row.status==='unknown'){add('uncertain',old,row);continue}
    if(row.status==='verified'){
      const newer=Number.isFinite(Date.parse(row.observed_at))&&
        (!old.observed_at||Date.parse(row.observed_at)>Date.parse(old.observed_at));
      add(newer?'verified':'updated',old,row);continue;
    }
    add(old.status==='verified'?'reopened':'updated',old,row);
  }
  for(const old of previous.values())add('absent',old,null);
  return events;
}
module.exports={compare};
