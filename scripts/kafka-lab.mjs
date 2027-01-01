// Real Kafka training run using the same FinTest HTTP routes and transactional outbox.
// All bank data is disposable. The broker must be local, explicit, and unauthenticated.
import assert from "node:assert/strict"
import { setTimeout as delay } from "node:timers/promises"
import { openDisposableBank } from "./disposable-bank.mjs"
import { localBroker,openKafkaBroker } from "./kafka/broker.mjs"
import { openElasticLab } from "./observability/elastic.mjs"
import { collectKafkaCorrelation,correlateKafka } from "./observability/kafka-correlation.mjs"

const args=process.argv.slice(2),keepTopics=args.includes("--keep-topics"),correlation=args.includes("--correlate"),keepIndex=args.includes("--keep-index")
if(args.some(x=>!["--keep-topics","--correlate","--keep-index"].includes(x))||(keepIndex&&!correlation))throw Error("Usage: pnpm lab:kafka [--keep-topics] [--correlate [--keep-index]]")
if(correlation&&["VERCEL","VERCEL_ENV","FINTEST_ENVIRONMENT","DATABASE_URL","DB_URL","NEON_DATABASE_URL"].some(k=>process.env[k]))throw Error("Correlation lab requires a disposable local fixture")
const address=localBroker(process.env.FINTEST_KAFKA_BROKER).address
const checks=[]
const check=(id,condition)=>{checks.push({id,status:condition?"PASSED":"FAILED"});assert.ok(condition,id)}
let bank,bus,failure,lab
const outcome={environment:"local-disposable-pglite",transport:"Apache Kafka",status:"FAILED",checks}
try{
  if(correlation)lab=await openElasticLab({elasticUrl:process.env.FINTEST_ELASTIC_URL,kibanaUrl:process.env.FINTEST_KIBANA_URL})
  bus=await openKafkaBroker(address,keepTopics)
  Object.assign(outcome,{runId:bus.runId,broker:bus.broker,clusterId:bus.clusterId,topics:bus.topics,consumerGroup:bus.group,records:bus.records,keepTopics})
  bank=await openDisposableBank()
  const {api}=bank,accounts=(await api("/api/accounts")).data
  const transfer=async(amount,idempotencyKey)=>{
    const res=await api("/api/transfers",{sourceAccountId:accounts.accounts[0].id,destinationAccountId:accounts.recipients[0].id,amount,idempotencyKey},201)
    const view=(await api("/api/events")).data
    const event=view.events.find(e=>e.source_request_id===res.meta.requestId)
    assert.equal(event?.status,"WAITING")
    return event
  }
  const successful=await transfer("10.00","kafka-success"),failing=await transfer("20.00","kafka-retry")
  const owned=new Map([[successful.id,successful],[failing.id,failing]])
  const snapshot=async()=> (await api("/api/events")).data
  const balances=bank.accountBalances
  const initial=await balances()
  const envelope=(row,attempt,mode,phase)=>({eventId:row.id,operationId:row.operation_id,sourceRequestId:row.source_request_id,eventType:row.event_type,attempt,mode,phase})
  check("KAFKA-01_OUTBOX_FROM_HTTP_TRANSFER",owned.size===2)
  await bus.start(async(kind,event)=>{
    const source=owned.get(event.eventId)
    assert.ok(source,"Unknown event in disposable fixture")
    assert.equal(event.operationId,source.operation_id)
    assert.equal(event.sourceRequestId,source.source_request_id)
    assert.equal(event.eventType,source.event_type)
    assert.ok([1,2,3].includes(event.attempt)&&["initial","redrive"].includes(event.phase))
    if(kind==="dead"){assert.equal(event.attempt,3);assert.equal(event.mode,"SIMULATE_FAILURE");return {status:"DEAD_LETTER_OBSERVED"}}
    assert.ok(["SUCCESS","SIMULATE_FAILURE"].includes(event.mode))
    const delivery=await api("/api/events",{eventId:event.eventId,action:"PROCESS",mode:event.mode,idempotencyKey:event.phase+"-"+event.attempt+"-"+event.eventId})
    const result=delivery.data
    if(result.status==="RETRY"){
      await bus.publish("retry",{...event,attempt:event.attempt+1})
    }else if(result.status==="DEAD"){
      await bus.publish("dead",event)
    }
    return {status:result.status,apiRequestId:delivery.meta.requestId,replayed:result.replayed}
  },e=>{failure=e})
  const wait=async(predicate)=>{
    const deadline=Date.now()+45000
    while(!predicate()){
      if(failure)throw failure
      if(Date.now()>deadline)throw Error("Timed out waiting for actual Kafka delivery")
      await delay(100)
    }
    if(failure)throw failure
  }
  const consumed=(eventId,status)=>bus.records.filter(r=>r.action==="consumed"&&r.eventId===eventId&&(!status||r.status===status))
  const ok=envelope(successful,1,"SUCCESS","initial")
  await bus.publish("outbox",ok)
  await bus.publish("outbox",ok) // Actual duplicate Kafka record (not just a repeated HTTP call).
  await wait(()=>consumed(successful.id).length===2)
  let view=await snapshot()
  check("KAFKA-02_DUPLICATE_DELIVERY_ONE_NOTIFICATION",view.notifications.filter(n=>n.event_id===successful.id).length===1&&consumed(successful.id)[1].replayed===true)
  check("KAFKA-03_BROKER_OFFSETS_DIFFER_FOR_DUPLICATE",consumed(successful.id)[0].offset!==consumed(successful.id)[1].offset)
  await bus.publish("outbox",envelope(failing,1,"SIMULATE_FAILURE","initial"))
  await wait(()=>consumed(failing.id,"DEAD_LETTER_OBSERVED").length===1)
  view=await snapshot()
  const dead=view.events.find(e=>e.id===failing.id)
  check("KAFKA-04_TWO_RETRIES_AND_DEAD_LETTER",dead.status==="DEAD"&&dead.attempts===3&&consumed(failing.id,"RETRY").length===2&&consumed(failing.id,"DEAD").length===1)
  check("KAFKA-05_NO_NOTIFICATION_ON_DEAD_EVENT",!view.notifications.some(n=>n.event_id===failing.id))
  const requeue=await api("/api/events",{eventId:failing.id,action:"REQUEUE",mode:"NONE",idempotencyKey:"redrive-"+failing.id})
  assert.equal(requeue.data.status,"WAITING")
  await bus.publish("outbox",envelope(failing,1,"SUCCESS","redrive"))
  await wait(()=>consumed(failing.id,"PROCESSED").length===1)
  view=await snapshot()
  check("KAFKA-06_REDRIVE_ONE_NOTIFICATION",view.events.find(e=>e.id===failing.id).status==="PROCESSED"&&view.notifications.filter(n=>n.event_id===failing.id).length===1)
  const trace=(await api("/api/trace?requestId="+failing.source_request_id)).data
  check("KAFKA-07_CORRELATE_HTTP_KAFKA_AND_LEDGER",trace.evidenceStatus==="FOUND"&&trace.ledger.length===2&&trace.attempts.length>=4&&bus.records.filter(r=>r.eventId===failing.id).every(r=>r.sourceRequestId===failing.source_request_id))
  const offsets=await bus.offsets()
  outcome.offsets=offsets
  for(const [kind,topic] of Object.entries(bus.topics)){
    const last=bus.records.filter(r=>r.action==="consumed"&&r.topic===topic).at(-1)
    const actual=offsets.find(t=>t.topic===topic)?.partitions?.find(p=>p.partition===0)?.offset
    check("KAFKA-08_COMMITTED_OFFSET_"+kind.toUpperCase(),last&&actual===last.committedOffset)
  }
  check("KAFKA-09_BANK_BALANCE_UNCHANGED_BY_CONSUMER",JSON.stringify(await balances())===JSON.stringify(initial))
  const successTrace=(await api("/api/trace?requestId="+successful.source_request_id)).data
  const projection=collectKafkaCorrelation({bank,bus,events:[successful,failing],traces:[successTrace,trace],requeueRequestId:requeue.meta.requestId})
  outcome.projection={documentCount:projection.documents.length,sourceRequestId:projection.source,workerRequestId:projection.worker}
  if(correlation)outcome.correlation=await correlateKafka({bus,lab,projection,check})
  outcome.status="PASSED"
}catch(e){outcome.error=String(e.message);process.exitCode=1}
finally{
  if(lab){outcome.cleanup=await lab.close(keepIndex);if(outcome.cleanup.status==="INCOMPLETE"){outcome.status="FAILED";outcome.error="Correlation cleanup incomplete";process.exitCode=1}}
  if(bus)await bus.close()
  if(bank)await bank.close()
  console.log(JSON.stringify(outcome,null,2))
}
