'use strict';
// Executed inside the operator's n8n container. Read only aggregate and last-run
// metadata for explicitly linked workflows. No execution payloads or credentials.
const {DatabaseSync}=require('node:sqlite');
const db=new DatabaseSync('/home/node/.n8n/database.sqlite',{readOnly:true});
db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1500; BEGIN');
try{
  const ids=JSON.parse(process.argv[1]);
  if(!Array.isArray(ids)||!ids.length||ids.length>100||ids.some(x=>!/^[A-Za-z0-9_-]{1,80}$/.test(x)))throw Error('Bad identifiers');
  const summary=db.prepare(`SELECT w.id, w.name, w.active, w.isArchived, w.versionId,
    count(e.id) AS runs, count(CASE WHEN e.status='error' THEN 1 END) AS errors,
    count(CASE WHEN e.status='success' THEN 1 END) AS successes
    FROM workflow_entity w LEFT JOIN execution_entity e ON e.workflowId=w.id AND e.deletedAt IS NULL
    WHERE w.id=? GROUP BY w.id`);
  const latest=db.prepare(`SELECT id,mode,status,startedAt,stoppedAt,workflowVersionId
    FROM execution_entity WHERE workflowId=? AND deletedAt IS NULL ORDER BY id DESC LIMIT 1`);
  // Inspect field names only when the most recent successful run predates
  // the current version. Never select values, headers or request bodies.
  function changeHint(id,previous,current){
    try{
      const fields=db.prepare(`SELECT json_extract(n.value,'$.id') AS nodeId,
        json_extract(n.value,'$.name') AS name, json_extract(f.value,'$.name') AS field
        FROM workflow_history h, json_each(h.nodes) n,
        json_each(n.value,'$.parameters.queryParameters.parameters') f
        WHERE h.workflowId=? AND h.versionId=?
        AND json_extract(n.value,'$.type') IN ('n8n-nodes-base.httpRequest','n8n-nodes-base.httpRequestTool')
        AND json_type(f.value,'$.name')='text' ORDER BY nodeId,field LIMIT 201`);
      const before=fields.all(id,previous),after=fields.all(id,current);
      if(before.length>200||after.length>200)return '';
      const names=(rows,n)=>rows.filter(x=>x.nodeId===n).map(x=>x.field);
      for(const row of after){
        if(!row.nodeId||!/^[-. A-Za-z0-9_]{1,64}$/.test(row.name))continue;
        const a=names(before,row.nodeId),b=names(after,row.nodeId);
        if(!a.length||[...a,...b].some(k=>!/^[_A-Za-z][_A-Za-z0-9]{0,47}$/.test(k)))continue;
        if(a.join(',')!==b.join(','))return row.name+' previously used '+a.join(', ')+'. It now uses '+b.join(', ')+'.';
      }
    }catch{/* History can be pruned or unavailable on other versions. */}
    return '';
  }
  const result=ids.map(id=>{
    const w=summary.get(id);
    if(!w)return {id,missing:true};
    const last=latest.get(id)||null;
    const change=last?.status==='success'&&last.workflowVersionId&&last.workflowVersionId!==w.versionId?
      changeHint(id,last.workflowVersionId,w.versionId):'';
    return {...w,last,change};
  });
  console.log(JSON.stringify(result));
}finally{db.exec('ROLLBACK');db.close()}
