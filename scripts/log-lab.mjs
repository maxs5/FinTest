// Real Elasticsearch + Kibana practice: synthetic payment 503, audit, retry and Request ID.
import assert from "node:assert/strict"
import { openDisposableBank } from "./disposable-bank.mjs"
import { openElasticLab } from "./observability/elastic.mjs"
import { collectEvidence } from "./observability/scenario.mjs"

const keep=process.argv.slice(2).includes("--keep-index")
if(process.argv.slice(2).some(arg=>arg!=="--keep-index"))throw Error("Usage: pnpm lab:logs [--keep-index]")
const checks=[]
const check=(name,condition)=>{checks.push({id:name,status:condition?"PASSED":"FAILED"});assert.ok(condition,name)}
let bank,lab
const outcome={environment:"local-disposable-pglite",transport:"Elasticsearch and Kibana",status:"FAILED",checks}
try{
  lab=await openElasticLab({elasticUrl:process.env.FINTEST_ELASTIC_URL,kibanaUrl:process.env.FINTEST_KIBANA_URL})
  Object.assign(outcome,{runId:lab.runId,index:lab.index,clusterId:lab.clusterId,version:lab.version,license:lab.license})
  check("LOG-01_BASIC_LOCAL_STACK",lab.license==="basic")
  bank=await openDisposableBank()
  const scenario=await collectEvidence(bank)
  const {documents,sourceRequestId:source,otherRequestId:other,workerRequestId:worker,trace}=scenario
  Object.assign(outcome,{sourceRequestId:source,workerRequestId:worker,unrelatedRequestId:other,paymentId:scenario.paymentId,documentCount:documents.length})
  check("LOG-02_REAL_503_PAYMENT_COMMITTED",trace.ledger.length===1&&trace.notifications.length===1)
  check("LOG-03_SOURCE_WORKER_CORRELATION",documents.some(d=>d.document.requestId===worker&&d.document.sourceRequestId===source&&d.document.component==="consumer"))
  await lab.create()
  const indexed=await lab.bulk(documents)
  check("LOG-04_REAL_BULK_INDEX",indexed.items.every(x=>x.index.status===201))
  const all=await lab.search({match_all:{}})
  check("LOG-05_DOCUMENT_COUNT",all.total===documents.length)
  await lab.bulk(documents)
  check("LOG-06_IDEMPOTENT_REINDEX",(await lab.search({match_all:{}})).total===all.total)
  const exact=await lab.search({term:{requestId:source}})
  check("LOG-07_EXACT_REQUEST_ID",exact.total>=2&&exact.rows.every(r=>r.requestId===source)&&exact.rows.some(r=>r.httpStatus===503)&&exact.rows.some(r=>r.action==="PAYMENT_COMPLETED"&&r.responseLost===true))
  const correlated=await lab.search({term:{sourceRequestId:source}})
  check("LOG-08_CORRELATED_WORKER_AND_REPLAY",correlated.rows.some(r=>r.component==="consumer"&&r.resultStatus==="RETRY")&&correlated.rows.some(r=>r.requestId===worker&&r.resultStatus==="PROCESSED")&&correlated.rows.some(r=>r.component==="http"&&r.httpStatus===200&&r.replayed===true))
  check("LOG-09_EXCLUDES_OTHER_TRANSFER",correlated.rows.every(r=>r.sourceRequestId===source)&&!correlated.rows.some(r=>r.requestId===other)&&(await lab.search({term:{sourceRequestId:other}})).total>0)
  const error=await lab.search({bool:{filter:[{term:{component:"http"}},{range:{httpStatus:{gte:500}}}]}})
  check("LOG-10_HTTP_503_NOT_INFERRED_FROM_RETRY",error.total===1&&error.rows[0].errorCode==="SIMULATED_RESPONSE_LOST"&&error.rows[0].requestId===source)
  check("LOG-11_NO_RAW_CREDENTIALS",all.rows.every(r=>!["password","cookie","authorization","email","body","payload"].some(k=>Object.hasOwn(r,k))))
  outcome.dataView=await lab.createView()
  check("LOG-12_KIBANA_DATA_VIEW",outcome.dataView.title===lab.index)
  outcome.sample=correlated.rows
  outcome.kql={error:"component : \"http\" and httpStatus >= 500",correlation:'sourceRequestId : "'+source+'"',worker:'requestId : "'+worker+'"'}
  outcome.status="PASSED"
}catch(e){outcome.error=String(e.message);process.exitCode=1}
finally{
  if(lab){outcome.cleanup=await lab.close(keep);if(outcome.cleanup.status==="INCOMPLETE"){outcome.status="FAILED";outcome.error="Cleanup incomplete: "+outcome.cleanup.errors.join("; ");process.exitCode=1}}
  if(bank)await bank.close()
  console.log(JSON.stringify(outcome,null,2))
}
