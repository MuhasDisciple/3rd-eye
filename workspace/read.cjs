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
  const result=ids.map(id=>{
    const w=summary.get(id);
    return w?{...w,last:latest.get(id)||null}:{id,missing:true};
  });
  console.log(JSON.stringify(result));
}finally{db.exec('ROLLBACK');db.close()}
