import test from "node:test"
import assert from "node:assert/strict"
import {randomUUID} from "node:crypto"
import {projectKafkaRecords} from "../scripts/observability/kafka-correlation.mjs"
const runner=randomUUID(),source=randomUUID(),event={id:randomUUID(),operation_id:randomUUID(),source_request_id:source}
const topics=Object.fromEntries(["outbox","retry","dead"].map(t=>[t,"fintest-qa-"+runner+"."+t]))
const worker=randomUUID()
const record={timestamp:"2027-01-01T00:00:00Z",phase:"initial",action:"consumed",topic:topics.outbox,partition:0,offset:"17",committedOffset:"18",eventId:event.id,sourceRequestId:source,attempt:1,status:"PROCESSED",apiRequestId:worker,replayed:false}
test("CORR-GUARD-01: projection preserves actual metadata, allows only owned source and topic",()=>{
 const rows=projectKafkaRecords([{...record,password:"not-exported",payload:{secret:"do-not-copy"}}],[event],runner,topics)
 assert.equal(rows[0].document.requestId,worker)
 assert.equal(rows[0].document.sourceRequestId,source)
 assert.equal(rows[0].document.committedOffset,"18")
 assert.equal(rows[0].document.topic,topics.outbox)
 assert.equal(rows[0].document.offset,"17")
 assert.ok(!("password" in rows[0].document)&&!("payload" in rows[0].document))
 for(const bad of [{sourceRequestId:randomUUID()},{topic:"unrelated"},{eventId:randomUUID()},{committedOffset:"17"},{apiRequestId:undefined},{offset:17},{timestamp:"invalid"}])assert.throws(()=>projectKafkaRecords([{...record,...bad}],[event],runner,topics))
 assert.throws(()=>projectKafkaRecords([record,record],[event],runner,topics))
})
test("CORR-GUARD-02: producer observations do not invent HTTP request IDs",()=>{
 const produced={...record,action:"produced",status:undefined,apiRequestId:undefined,committedOffset:undefined}
 const row=projectKafkaRecords([produced],[event],runner,topics)[0].document
 assert.equal(row.action,"KAFKA_PRODUCED")
 assert.equal(row.sourceRequestId,source)
 assert.equal(row.requestId,undefined)
})
test("CORR-GUARD-03: caller-supplied target is refused by bounded agent CLI",async()=>{
 const {spawnSync}=await import("node:child_process")
 for(const extra of [["https://example.test"],["--keep","http://127.0.0.1:9200"]]){
  const result=spawnSync(process.execPath,["scripts/qa-agent.mjs","run","correlation",...extra],{encoding:"utf8",timeout:5000})
  assert.equal(result.status,2)
  assert.equal(JSON.parse(result.stdout).error,"INVALID_COMMAND")
 }
})
