// Execute real routes in the disposable bank, project only allowlisted evidence fields.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const safeToken=/^[A-Z0-9_]{1,80}$/
const id=(v)=>typeof v==="string"&&uuid.test(v)?v:undefined
const token=(v)=>typeof v==="string"&&safeToken.test(v)?v:undefined
const observedDate=(v)=>{const d=new Date(v);assert.ok(Number.isFinite(d.getTime()),"Missing actual timestamp");return d.toISOString()}
const level=(s)=>s==="DEAD"?"ERROR":s==="RETRY"?"WARN":"INFO"
const doc=(component,key,row)=>({id:createHash("sha256").update(component+":"+key).digest("hex"),document:{component,...row}})

export function projectEvidence(requests,traces,linked){
  const rows=[]
  for(const request of requests){
    // Authentication and read-only lab navigation are deliberately excluded.
    if(!["/api/transfers","/api/payments","/api/events"].includes(request.route)||request.method!=="POST")continue
    const requestId=id(request.requestId);assert.ok(requestId)
    const relation=linked.get(requestId)
    const errorCode=token(request.errorCode)
    rows.push(doc("http",requestId,{
      "@timestamp":observedDate(request.timestamp),requestId,sourceRequestId:relation?.sourceRequestId??requestId,
      ...(relation?.operationId?{operationId:relation.operationId}:{}),...(relation?.replayed!==undefined?{replayed:relation.replayed}:{}),
      level:request.httpStatus>=500?"ERROR":request.httpStatus>=400?"WARN":"INFO",action:"HTTP_RESPONSE",
      route:request.route,method:request.method,httpStatus:request.httpStatus,durationMs:request.durationMs,
      ...(errorCode?{errorCode}:{}),message:request.method+" "+request.route+" returned "+request.httpStatus
    }))
  }
  for(const trace of traces){
    assert.ok(id(trace.sourceRequestId)&&trace.evidenceStatus==="FOUND")
    const operationId=id(trace.events[0]?.operation_id)
    for(const audit of trace.audits){
      const requestId=id(audit.metadata?.requestId),action=token(audit.action)
      if(!requestId||!action||!id(audit.id))continue
      const status=action.startsWith("EVENT_")?token(action.slice(6)):undefined
      rows.push(doc("audit",audit.id,{
        "@timestamp":observedDate(audit.created_at),requestId,sourceRequestId:trace.sourceRequestId,
        ...(operationId?{operationId}:{}),...(audit.entity_type==="event"&&id(audit.entity_id)?{eventId:audit.entity_id}:{}),
        action,level:level(status),...(typeof audit.metadata?.simulatedResponseLoss==="boolean"?{responseLost:audit.metadata.simulatedResponseLoss}:{}),
        message:action
      }))
    }
    for(const attempt of trace.attempts){
      const requestId=id(attempt.request_id),status=token(attempt.result_status)
      assert.ok(requestId&&status&&id(attempt.event_id))
      rows.push(doc("consumer",requestId,{
        "@timestamp":observedDate(attempt.created_at),requestId,sourceRequestId:trace.sourceRequestId,
        ...(operationId?{operationId}:{}),eventId:attempt.event_id,action:"CONSUMER_ATTEMPT",resultStatus:status,attempt:Number(attempt.result_attempts),level:level(status),message:"Consumer outcome: "+status
      }))
    }
  }
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
  return rows
}

export async function collectEvidence(bank){
  const {api}=bank,accounts=(await api("/api/accounts")).data
  const card=(await api("/api/cards",{action:"create",accountId:accounts.accounts[0].id,limit:"100.00"},201)).data
  await api("/api/scenarios",{mode:"PAYMENT_RESPONSE_LOST"})
  const pay={cardId:card.id,merchant:"Synthetic log lab",amount:"10.00",idempotencyKey:"log-payment"}
  const before=await bank.accountBalances()
  const lost=await api("/api/payments",pay,503)
  assert.equal(lost.error,"SIMULATED_RESPONSE_LOST")
  const source=lost.meta.requestId
  const afterLost=await bank.accountBalances()
  const replay=await api("/api/payments",pay,200)
  assert.equal(replay.data.replayed,true)
  assert.deepEqual(await bank.accountBalances(),afterLost,"Replay must not debit twice")
  assert.notDeepEqual(before,afterLost)
  const event=(await api("/api/events")).data.events.find(e=>e.source_request_id===source)
  assert.ok(event&&event.status==="WAITING")
  assert.equal(replay.data.id,event.operation_id)
  const fail=await api("/api/events",{eventId:event.id,action:"PROCESS",mode:"SIMULATE_FAILURE",idempotencyKey:"log-retry"})
  assert.equal(fail.data.status,"RETRY")
  const recovered=await api("/api/events",{eventId:event.id,action:"PROCESS",mode:"SUCCESS",idempotencyKey:"log-recover"})
  assert.equal(recovered.data.status,"PROCESSED")
  const other=await api("/api/transfers",{sourceAccountId:accounts.accounts[0].id,destinationAccountId:accounts.recipients[0].id,amount:"2.00",idempotencyKey:"log-unrelated"},201)
  const trace=(await api("/api/trace?requestId="+source)).data
  const worker=(await api("/api/trace?requestId="+recovered.meta.requestId)).data
  const otherTrace=(await api("/api/trace?requestId="+other.meta.requestId)).data
  assert.equal(worker.sourceRequestId,source)
  assert.equal(trace.ledger.length,1)
  assert.equal(trace.notifications.length,1)
  assert.ok(trace.audits.some(a=>a.action==="PAYMENT_COMPLETED"&&a.metadata.simulatedResponseLoss===true))
  const linked=new Map([source,replay.meta.requestId,fail.meta.requestId,recovered.meta.requestId].map(requestId=>[requestId,{sourceRequestId:source,operationId:event.operation_id,...(requestId===replay.meta.requestId?{replayed:true}:{})}]))
  const documents=projectEvidence(bank.requests,[trace,otherTrace],linked)
  return {documents,sourceRequestId:source,workerRequestId:recovered.meta.requestId,otherRequestId:other.meta.requestId,paymentId:event.operation_id,trace,afterLost}
}
