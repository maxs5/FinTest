// Index actual observed producer/consumer metadata and HTTP/audit/attempts from the same bank fixture.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { projectEvidence } from "./scenario.mjs"

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const offset=/^\d{1,30}$/
const statuses=["PROCESSED","RETRY","DEAD","DEAD_LETTER_OBSERVED"]
export function projectKafkaRecords(records,events,brokerRunId,topics){
  assert.match(brokerRunId,uuid)
  assert.deepEqual(Object.values(topics).sort(),["dead","outbox","retry"].map(kind=>"fintest-qa-"+brokerRunId+"."+kind).sort())
  assert.ok(records.length>0&&records.length<=40)
  const owned=new Map(events.map(e=>[e.id,e]))
  const rows=records.map(r=>{
    const event=owned.get(r.eventId)
    assert.ok(event&&uuid.test(event.id)&&uuid.test(event.operation_id)&&uuid.test(event.source_request_id))
    assert.equal(r.sourceRequestId,event.source_request_id)
    assert.ok(Object.values(topics).includes(r.topic)&&["produced","consumed"].includes(r.action))
    assert.ok(Number.isInteger(r.partition)&&r.partition>=0&&typeof r.offset==="string"&&offset.test(r.offset))
    assert.ok([1,2,3].includes(r.attempt)&&["initial","redrive"].includes(r.phase))
    const timestamp=new Date(r.timestamp)
    assert.ok(Number.isFinite(timestamp.getTime()))
    if(r.action==="consumed"){
      assert.ok(statuses.includes(r.status)&&typeof r.committedOffset==="string"&&offset.test(r.committedOffset))
      assert.equal(BigInt(r.committedOffset),BigInt(r.offset)+1n)
      if(r.status!=="DEAD_LETTER_OBSERVED")assert.ok(typeof r.apiRequestId==="string"&&uuid.test(r.apiRequestId))
    }
    const id=createHash("sha256").update([brokerRunId,r.action,r.topic,r.partition,r.offset].join(":")).digest("hex")
    return {id,document:{
      "@timestamp":timestamp.toISOString(),component:"kafka",brokerRunId,action:r.action==="produced"?"KAFKA_PRODUCED":"KAFKA_CONSUMED",
      sourceRequestId:r.sourceRequestId,eventId:event.id,operationId:event.operation_id,topic:r.topic,partition:r.partition,offset:r.offset,attempt:r.attempt,phase:r.phase,
      ...(r.action==="consumed"?{resultStatus:r.status,committedOffset:r.committedOffset,...(r.apiRequestId?{requestId:r.apiRequestId}:{}),...(typeof r.replayed==="boolean"?{replayed:r.replayed}:{})}:{}),
      level:r.status==="DEAD"||r.status==="DEAD_LETTER_OBSERVED"?"ERROR":r.status==="RETRY"?"WARN":"INFO",
      message:r.action+" Kafka record"
    }}
  })
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
  return rows
}
export function collectKafkaCorrelation({bank,bus,events,traces,requeueRequestId}){
  const [success,failed]=events
  const [successTrace,failedTrace]=traces
  assert.equal(traces.length,2)
  assert.equal(successTrace.sourceRequestId,success.source_request_id)
  assert.equal(failedTrace.sourceRequestId,failed.source_request_id)
  assert.ok(traces.every(t=>t.evidenceStatus==="FOUND"&&t.ledger.length===2))
  const linked=new Map()
  for(const event of events){
    linked.set(event.source_request_id,{sourceRequestId:event.source_request_id,operationId:event.operation_id})
    for(const r of bus.records.filter(r=>r.eventId===event.id&&r.apiRequestId)){
      linked.set(r.apiRequestId,{sourceRequestId:event.source_request_id,operationId:event.operation_id,...(typeof r.replayed==="boolean"?{replayed:r.replayed}:{})})
    }
  }
  linked.set(requeueRequestId,{sourceRequestId:failed.source_request_id,operationId:failed.operation_id})
  const httpDocs=projectEvidence(bank.requests,traces,linked)
  const kafkaDocs=projectKafkaRecords(bus.records,events,bus.runId,bus.topics)
  const documents=[...httpDocs,...kafkaDocs]
  const source=failed.source_request_id,other=success.source_request_id
  const worker=bus.records.find(r=>r.eventId===failed.id&&r.status==="PROCESSED")?.apiRequestId
  assert.ok(worker&&kafkaDocs.some(r=>r.document.sourceRequestId===source)&&httpDocs.some(r=>r.document.requestId===source&&r.document.httpStatus===201),"Same source actual evidence missing")
  return {documents,source,other,worker}
}
export async function correlateKafka({bus,lab,projection,check}){
  const {documents,source,other,worker}=projection
  check("CORR-01_REAL_HTTP_LEDGER_AND_BROKER_SOURCE",documents.some(r=>r.document.component==="http"&&r.document.requestId===source&&r.document.httpStatus===201)&&documents.some(r=>r.document.component==="kafka"&&r.document.requestId===worker&&r.document.sourceRequestId===source))
  await lab.create()
  const indexed=await lab.bulk(documents)
  check("CORR-02_EXACT_DOCUMENT_COUNT",(await lab.search({match_all:{}})).total===documents.length&&indexed.items.every(x=>x.index.status===201))
  const exact=await lab.search({term:{sourceRequestId:source}})
  const expected=documents.filter(r=>r.document.sourceRequestId===source).map(r=>r.document)
  const indexedKafka=exact.rows.filter(r=>r.component==="kafka")
  const projectedKafka=expected.filter(r=>r.component==="kafka")
  // Check each observed Kafka topic/partition/offset, not just the count.
  check("CORR-03_KAFKA_RECORD_IDENTITY",indexedKafka.length===projectedKafka.length&&projectedKafka.every(p=>indexedKafka.some(r=>r.action===p.action&&r.topic===p.topic&&r.partition===p.partition&&r.offset===p.offset&&r.eventId===p.eventId&&r.committedOffset===p.committedOffset)))
  check("CORR-04_HTTP_RETRY_DLQ_REDRIVE",exact.total===expected.length&&exact.rows.some(r=>r.component==="http"&&r.requestId===source&&r.httpStatus===201)&&indexedKafka.some(r=>r.topic===bus.topics.retry&&r.resultStatus==="RETRY")&&indexedKafka.some(r=>r.topic===bus.topics.dead&&r.resultStatus==="DEAD_LETTER_OBSERVED")&&indexedKafka.some(r=>r.phase==="redrive"&&r.resultStatus==="PROCESSED"))
  const workerRows=await lab.search({term:{requestId:worker}})
  check("CORR-05_EXACT_WORKER_CORRELATION",["http","consumer","kafka"].every(component=>workerRows.rows.some(r=>r.component===component&&r.sourceRequestId===source))&&workerRows.rows.every(r=>r.requestId===worker))
  const otherRows=await lab.search({term:{sourceRequestId:other}})
  check("CORR-06_EXCLUDE_UNRELATED_OPERATION",exact.rows.every(r=>r.sourceRequestId===source)&&otherRows.rows.some(r=>r.component==="kafka")&&otherRows.rows.every(r=>r.sourceRequestId===other))
  await lab.bulk(documents)
  check("CORR-07_IDEMPOTENT_REINDEX",(await lab.search({match_all:{}})).total===documents.length)
  const dataView=await lab.createView()
  check("CORR-08_REAL_KIBANA_DATA_VIEW",dataView.title===lab.index)
  return {sourceRequestId:source,otherRequestId:other,workerRequestId:worker,brokerRunId:bus.runId,index:lab.index,documentCount:documents.length,dataView,sample:exact.rows,kql:{correlation:'sourceRequestId : "'+source+'"',worker:'requestId : "'+worker+'"',kafka:'component : "kafka" and sourceRequestId : "'+source+'"'}}
}
