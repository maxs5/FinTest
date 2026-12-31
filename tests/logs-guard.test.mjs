import test from "node:test"
import assert from "node:assert/strict"
import { localOrigin,openElasticLab,verifyKibanaStatus,readJsonResponse } from "../scripts/observability/elastic.mjs"
import { openDisposableBank } from "../scripts/disposable-bank.mjs"
import { collectEvidence } from "../scripts/observability/scenario.mjs"

test("LOG-GUARD-01: local Elastic and Kibana targets must be exact loopback HTTP origins",()=>{
  assert.equal(localOrigin(undefined,19200),"http://127.0.0.1:19200")
  assert.equal(localOrigin("http://127.0.0.1:15601",15601),"http://127.0.0.1:15601")
  for(const value of ["http://localhost:19200","https://127.0.0.1:19200","http://127.0.0.1:19200/path","http://127.0.0.1:0","http://127.0.0.1:65536","http://192.168.1.2:9200","http://127.0.0.1:9200@evil.example","http://example.com:9200"])
    assert.throws(()=>localOrigin(value,19200),/only http/)
})
test("LOG-GUARD-02: hosted runtime refuses local logging driver before network access",async()=>{
  const previous=process.env.FINTEST_ENVIRONMENT
  process.env.FINTEST_ENVIRONMENT="qa"
  try{await assert.rejects(openElasticLab(),/local disposable/)}
  finally{if(previous===undefined)delete process.env.FINTEST_ENVIRONMENT;else process.env.FINTEST_ENVIRONMENT=previous}
})
test("LOG-API-01: actual HTTP 503, database audit and worker correlation are projected without credentials",async()=>{
  const bank=await openDisposableBank()
  try{
    const evidence=await collectEvidence(bank)
    const rows=evidence.documents.map(x=>x.document)
    const failed=rows.filter(r=>r.component==="http"&&r.httpStatus>=500)
    assert.equal(failed.length,1)
    assert.equal(failed[0].requestId,evidence.sourceRequestId)
    assert.equal(failed[0].errorCode,"SIMULATED_RESPONSE_LOST")
    assert.ok(rows.some(r=>r.component==="audit"&&r.action==="PAYMENT_COMPLETED"&&r.responseLost))
    assert.ok(rows.some(r=>r.component==="consumer"&&r.resultStatus==="RETRY"))
    assert.ok(rows.some(r=>r.component==="consumer"&&r.requestId===evidence.workerRequestId&&r.sourceRequestId===evidence.sourceRequestId))
    assert.ok(rows.some(r=>r.component==="http"&&r.replayed===true&&r.httpStatus===200))
    assert.ok(rows.some(r=>r.requestId===evidence.otherRequestId&&r.sourceRequestId===evidence.otherRequestId))
    assert.ok(!rows.some(r=>r.route==="/api/auth"||["email","password","payload","cookie","authorization","body"].some(k=>Object.hasOwn(r,k))))
    assert.ok(evidence.trace.ledger.length===1)
  }finally{await bank.close()}
})


test("LOG-GUARD-03: redacted Kibana status cannot prove service identity or saved object readiness",()=>{
  assert.throws(()=>verifyKibanaStatus({status:{overall:{level:"available"}}}),/Kibana version unavailable/)
  const valid={version:{number:"9.6.0"},status:{overall:{level:"degraded"},core:{elasticsearch:{level:"available"},savedObjects:{level:"available"}}}}
  assert.deepEqual(verifyKibanaStatus(valid),{version:"9.6.0",overall:"degraded"})
  assert.throws(()=>verifyKibanaStatus({...valid,status:{...valid.status,core:{...valid.status.core,savedObjects:{level:"unavailable"}}}}),/saved objects/)
})


test("LOG-GUARD-04: Kibana empty successful DELETE is accepted; missing JSON on reads is not",async()=>{
  assert.deepEqual(await readJsonResponse(new Response(null,{status:200}),"DELETE","/local/view"),{})
  assert.deepEqual(await readJsonResponse(new Response(null,{status:204}),"DELETE","/local/view"),{})
  await assert.rejects(readJsonResponse(new Response(null,{status:200}),"GET","/local/view"),/no JSON/)
  await assert.rejects(readJsonResponse(new Response(null,{status:404}),"GET","/local/view"),/HTTP 404/)
})
