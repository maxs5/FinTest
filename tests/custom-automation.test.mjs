import {after,before,test} from "node:test"
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {randomUUID} from "node:crypto"
import {openLocalDatabase} from "../scripts/local-db.mjs"
import {makeHandler} from "../server/http.ts"
import {evaluateAssertions,parseAutomationPlan} from "../shared/custom-automation.ts"
let pg,server,base,alice,bob
before(async()=>{
  pg=await openLocalDatabase()
  const db={query:(sql,params)=>pg.query(sql,params),transaction:fn=>pg.transaction(fn)}
  const routes=new Map(["auth","automation","candidate","accounts","trace","logs","qa"].map(n=>["/api/"+n,makeHandler(n,db,false)]))
  server=createServer((req,res)=>void routes.get(new URL(req.url,"http://local").pathname)(req,res))
  await new Promise(r=>server.listen(0,"127.0.0.1",r));base="http://127.0.0.1:"+server.address().port
  alice=await signup("auto-a");bob=await signup("auto-b")
})
after(async()=>{if(server)await new Promise(r=>server.close(r));if(pg)await pg.close()})
async function req(path,cookie,body){
  const res=await fetch(base+path,{method:body===undefined?"GET":"POST",headers:{...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})})
  return {status:res.status,headers:res.headers,body:await res.json(),cookie:res.headers.get("set-cookie")?.split(";")[0]}
}
async function signup(name){
  const r=await req("/api/auth",null,{action:"register",email:name+"@example.test",name,password:"SyntheticTestPassword123"})
  assert.equal(r.status,201);return r.cookie
}
const auto=(body,cookie=alice)=>req("/api/automation",cookie,body)
const assertion=(path,expected,operator="eq")=>({path,operator,expected})
const plan=(revision="candidate-v1")=>({schemaVersion:1,name:"Learner scenario",revision,steps:[
  {input:{operation:"transfer",amount:"12.34",idempotencyKey:"a"},assertions:[assertion("status",201),assertion("data.state.balances.EUR","987.66")]},
  {input:{operation:"transfer",amount:"-1",idempotencyKey:"b"},assertions:[assertion("status",400),assertion("data.state.balances.EUR","987.66"),assertion("data.error","INVALID_AMOUNT")]},
]})
test("AUTO-VALIDATION: strict plans, primitive assertions, no arbitrary commands or paths",async()=>{
  assert.equal((await auto(undefined,null)).status,401)
  assert.equal((await auto({action:"start",plan:plan()},null)).status,401)
  for(const mutation of [
    p=>p.url="https://example.com",p=>p.steps[0].input={operation:{command:"x"}},p=>p.steps[0].assertions[0].path="data.__proto__.x",p=>p.steps[0].assertions[0].operator="execute",p=>p.steps[0].assertions[0].expected={script:"x"},p=>p.steps=[],p=>p.revision="main"
  ]){
    const p=plan();mutation(p);assert.equal((await auto({action:"start",plan:p})).status,400)
  }
  const a=[assertion("data.missing",null),assertion("data.null",null),assertion("data.missing",null,"missing"),assertion("data.n","1"),assertion("data.array.length",2)]
  assert.deepEqual(evaluateAssertions(a,{status:200,data:{null:null,n:1,array:[1,2]}}).map(x=>x.outcome),["FAILED","PASSED","PASSED","FAILED","PASSED"])
})
test("AUTO-HTTP: start, actual HTTP status, durable evidence, scoped history and resume",async()=>{
  const before=(await req("/api/accounts",alice)).body.data
  const start=await auto({action:"start",plan:plan()});assert.equal(start.status,201)
  const id=start.body.data.id
  assert.equal((await auto({action:"step",runId:id,index:1})).status,409)
  assert.equal((await auto({action:"step",runId:id,index:0},bob)).status,404)
  const first=await auto({action:"step",runId:id,index:0})
  assert.equal(first.status,201);assert.equal(first.headers.get("x-request-id"),first.body.data.step.requestId)
  assert.equal(first.body.data.summary.status,"IN_PROGRESS")
  assert.equal((await auto({action:"step",runId:id,index:0})).status,409)
  const resumed=await req("/api/automation?runId="+id,alice)
  assert.equal(resumed.body.data.summary.completedSteps,1)
  const next=await auto({action:"step",runId:id,index:1})
  assert.equal(next.status,400)
  assert.equal(next.body.data.step.status,next.status)
  assert.equal(next.body.data.summary.status,"PASSED")
  assert.equal(next.body.data.summary.passed,5)
  const detail=await req("/api/automation?runId="+id,alice)
  assert.equal(detail.body.data.steps.length,2)
  assert.equal(detail.body.data.summary.status,"PASSED")
  assert.equal((await req("/api/automation?runId="+id,bob)).status,404)
  assert.equal((await auto(undefined,bob)).body.data.runs.length,0)
  assert.equal((await auto()).body.data.runs[0].id,id)
  assert.deepEqual((await req("/api/accounts",alice)).body.data,before)
  assert.equal((await req("/api/candidate",alice)).body.data.state.balances.EUR,"1000.00")
  const trace=await req("/api/trace?requestId="+next.body.data.step.requestId,alice)
  assert.ok(JSON.stringify(trace.body.data).includes(next.body.data.step.requestId))
  assert.equal((await req("/api/logs?requestId="+next.body.data.step.requestId,bob)).body.data.length,0)
})
test("AUTO-OUTCOMES: failed assertions stay failed, browser-only assertion skipped, exact revision",async()=>{
  const p=plan("candidate-v2");p.steps=p.steps.slice(0,1);p.steps[0].assertions=[assertion("status",200),assertion("ui.eur","EUR 987.66")]
  let id=(await auto({action:"start",plan:p})).body.data.id
  const fail=await auto({action:"step",runId:id,index:0})
  assert.equal(fail.status,201);assert.equal(fail.body.data.summary.status,"FAILED")
  assert.equal(fail.body.data.summary.skipped,1);assert.equal(fail.body.data.summary.failed,1)
  assert.equal(fail.body.data.step.data.revision,"candidate-v2")
  p.steps[0].assertions[0].expected=201
  id=(await auto({action:"start",plan:p})).body.data.id
  const partial=await auto({action:"step",runId:id,index:0})
  assert.equal(partial.body.data.summary.status,"PARTIAL")
  assert.equal(partial.body.data.summary.passed,1)
  assert.equal(partial.body.data.summary.skipped,1)
  assert.ok(!JSON.stringify(partial.body).includes("BL-01"))
  assert.equal(parseAutomationPlan(p).schemaVersion,1)
})

test("AUTO-LINK: import actual server summary, partial blocked, idempotency and ownership",async()=>{
  const qa=(body,cookie=alice)=>req("/api/qa",cookie,body)
  const createCase=async(cookie,name)=>{
    const req=(await qa({action:"requirement.create",title:name,specification:"Own test requirement"},cookie)).body.data
    return (await qa({action:"case.create",requirementId:req.id,title:name,steps:"Run plan",expected:"Contract",priority:"HIGH"},cookie)).body.data
  }
  const tc=await createCase(alice,"Own case"),other=await createCase(bob,"Other case")
  const p=plan("candidate-v2")
  p.steps=p.steps.slice(0,1);p.steps[0].assertions.push(assertion("ui.eur","EUR 987.66"))
  const started=(await auto({action:"start",plan:p})).body.data
  const input={action:"automation.import",runId:started.id,caseId:tc.id}
  assert.equal((await qa(input)).status,409)
  const finished=await auto({action:"step",runId:started.id,index:0})
  assert.equal(finished.body.data.summary.status,"PARTIAL")
  assert.equal((await qa({...input,status:"PASSED"})).status,400)
  assert.equal((await qa({...input,caseId:other.id},bob)).status,404)
  const attached=await qa(input)
  assert.equal(attached.status,200);assert.equal(attached.body.data.resultStatus,"BLOCKED")
  assert.equal(attached.body.data.source,"IMPORTED")
  assert.equal((await qa(input)).body.data.replayed,true)
  assert.equal((await qa({...input,caseId:(await createCase(alice,"Other own case")).id})).status,409)
  const ws=(await qa(undefined)).body.data
  const result=ws.results.find(r=>r.id===attached.body.data.resultId)
  assert.equal(result.request_id,started.id)
  assert.equal(JSON.parse(result.evidence).source,"SERVER_RECORDED_AUTOMATION")
  assert.equal((await qa({action:"report.import",report:{runId:started.id,suite:"regression",environment:"local-disposable-pglite",checks:[{name:"x",status:"passed"}]}})).status,409)
})

test("AUTO-SUITE: real saved scenarios, atomic isolated batch, mixed outcomes, resume and ownership",async()=>{
  const user=await signup("suite-a"),other=await signup("suite-b")
  const send=(body,cookie=user)=>auto(body,cookie)
  const get=(query,cookie=user)=>req("/api/automation?"+query,cookie)
  const bank=(await req("/api/accounts",user)).body.data
  const make=async(name,expected)=>{
    const p=plan();p.name=name;p.steps=p.steps.slice(0,1);p.steps[0].assertions=[assertion("status",expected),assertion("data.state.balances.EUR","987.66")]
    const start=(await send({action:"start",plan:p})).body.data
    assert.equal((await send({action:"step",runId:start.id,index:0})).status,201)
    return start.id
  }
  const pass=await make("Positive scenario",201), fail=await make("Negative observation",400)
  const incomplete=(await send({action:"start",plan:plan()})).body.data.id
  assert.equal((await send({action:"suite.create",name:"bad",sourceRunIds:[incomplete]})).status,409)
  assert.equal((await send({action:"suite.create",name:"bad",sourceRunIds:[pass,pass]})).status,400)
  assert.equal((await send({action:"suite.create",name:"bad",sourceRunIds:[pass]},other)).status,404)
  const r=await send({action:"suite.create",name:"Release smoke",sourceRunIds:[pass,fail]})
  assert.equal(r.status,201);const suiteId=r.body.data.id
  assert.equal((await get("view=suites",other)).body.data.suites.length,0)
  const executionKey=randomUUID(), action={action:"suite.start",suiteId,revision:"candidate-v2",executionKey}
  assert.equal((await send(action,other)).status,404)
  const remaining=(await send()).body.data.remaining
  const [first,second]=await Promise.all([send(action),send(action)])
  assert.equal(first.status,200);assert.equal(second.status,200)
  assert.deepEqual(first.body.data.runIds,second.body.data.runIds)
  assert.equal([first,second].filter(x=>x.body.data.replayed).length,1)
  const batch=first.body.data
  assert.equal(batch.summary.status,"IN_PROGRESS")
  assert.equal(batch.runs.length,2)
  assert.ok(batch.runs.every(x=>x.plan.revision==="candidate-v2"&&x.steps.length===0&&x.suiteBatchId===batch.id))
  assert.equal((await send()).body.data.remaining,remaining-2)
  assert.equal((await get("batchId="+batch.id,other)).status,404)
  assert.equal((await send({...action,revision:"candidate-v1"})).status,409)
  await send({action:"step",runId:batch.runIds[0],index:0})
  const resumed=(await get("batchId="+batch.id)).body.data
  assert.equal(resumed.summary.pending,1);assert.equal(resumed.summary.passed,1)
  await send({action:"step",runId:batch.runIds[1],index:0})
  const result=(await get("batchId="+batch.id)).body.data
  assert.deepEqual(result.summary,{total:2,pending:0,failed:1,partial:0,passed:1,status:"FAILED"})
  assert.ok(result.runs.every(x=>x.steps[0].data.state.balances.EUR==="987.66"))
  assert.ok((await get("view=suites")).body.data.batches.some(x=>x.id===batch.id))
  assert.deepEqual((await req("/api/accounts",user)).body.data,bank)
  assert.equal((await get("batchId="+batch.id+"&view=suites")).status,400)
})

test("AUTO-SUITE-PARTIAL: skipped UI assertions never make an online suite pass",async()=>{
  const cookie=await signup("suite-partial")
  const p=plan();p.name="Mixed UI";p.steps=p.steps.slice(0,1);p.steps[0].assertions.push(assertion("ui.eur","EUR 987.66"))
  const source=(await auto({action:"start",plan:p},cookie)).body.data
  await auto({action:"step",runId:source.id,index:0},cookie)
  const suite=(await auto({action:"suite.create",name:"UI suite",sourceRunIds:[source.id]},cookie)).body.data
  const batch=(await auto({action:"suite.start",suiteId:suite.id,revision:"candidate-v2",executionKey:randomUUID()},cookie)).body.data
  await auto({action:"step",runId:batch.runIds[0],index:0},cookie)
  const done=(await req("/api/automation?batchId="+batch.id,cookie)).body.data
  assert.deepEqual(done.summary,{total:1,pending:0,failed:0,partial:1,passed:0,status:"PARTIAL"})
})
test("AUTO-SUITE-LIMIT: insufficient lifetime quota rejects the whole reservation, no phantom runs",async()=>{
  const cookie=await signup("suite-quota")
  const p=plan();p.steps=p.steps.slice(0,1)
  const ids=[]
  for(let i=0;i<59;i++){
    const started=await auto({action:"start",plan:p},cookie)
    assert.equal(started.status,201)
    if(i<2){
      ids.push(started.body.data.id)
      assert.equal((await auto({action:"step",runId:ids[i],index:0},cookie)).status,201)
    }
  }
  const suite=(await auto({action:"suite.create",name:"Two scenarios",sourceRunIds:ids},cookie)).body.data
  assert.equal((await auto({action:"suite.start",suiteId:suite.id,revision:"candidate-v1",executionKey:randomUUID()},cookie)).status,409)
  assert.equal((await auto(undefined,cookie)).body.data.remaining,1)
  assert.equal((await req("/api/automation?view=suites",cookie)).body.data.batches.length,0)
})
