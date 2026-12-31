import {after,before,test} from "node:test"
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {createHash} from "node:crypto"
import {openLocalDatabase} from "../scripts/local-db.mjs"
import {makeHandler} from "../server/http.ts"
import {blindDefects,correctedInV2} from "../server/blind-candidate-catalog.ts"

let pg,server,base,learner,other,mentor,admin
before(async()=>{
  pg=await openLocalDatabase()
  const db={query:(sql,params)=>pg.query(sql,params),transaction:fn=>pg.transaction(fn)}
  const routes=new Map(["auth","candidate","accounts","logs","trace","qa"].map(name=>["/api/"+name,makeHandler(name,db,false)]))
  server=createServer((req,res)=>void routes.get(new URL(req.url,"http://local").pathname)(req,res))
  await new Promise(r=>server.listen(0,"127.0.0.1",r))
  base="http://127.0.0.1:"+server.address().port
  learner=await signup("blind-learner")
  other=await signup("blind-other")
  mentor=await signup("blind-mentor","MENTOR","b".repeat(64))
  admin=await signup("blind-admin","ADMIN","a".repeat(64))
})
after(async()=>{if(server)await new Promise(r=>server.close(r));if(pg)await pg.close()})
async function req(path,cookie,body){
  const res=await fetch(base+path,{method:body===undefined?"GET":"POST",headers:{...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})})
  const json=await res.json()
  return {status:res.status,...json,cookie:res.headers.get("set-cookie")?.split(";")[0]}
}
async function signup(name,role,inviteCode){
  const email=name+"@example.test"
  if(role)await pg.query("INSERT INTO qa_invites(code_hash,email,role,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '15 minutes')",[createHash("sha256").update(inviteCode).digest("hex"),email,role])
  const out=await req("/api/auth",null,{action:"register",email,name,password:"FakeOnlyPassword123",...(inviteCode?{inviteCode}:{})})
  assert.equal(out.status,201,JSON.stringify(out))
  return out.cookie
}
const candidate=(body,cookie=learner)=>req("/api/candidate",cookie,body)
const pathValue=(obj,path)=>path.split(".").reduce((v,k)=>v?.[k],obj)
test("BLIND-ACCESS: real session required; role-restricted answer key; no answer key in learner response",async()=>{
  assert.equal((await req("/api/candidate")).status,401)
  assert.equal((await req("/api/candidate?view=catalog",learner)).status,403)
  const normal=await candidate()
  assert.equal(normal.status,200)
  assert.equal(normal.data.revision,"candidate-v1")
  assert.equal(normal.data.state.balances.EUR,"1000.00")
  assert.ok(!JSON.stringify(normal.data).includes("BL-01"))
  assert.equal((await req("/api/candidate?view=catalog",admin)).status,403)
  for(const cookie of [mentor]){
    const catalog=await req("/api/candidate?view=catalog",cookie)
    assert.equal(catalog.status,200)
    assert.equal(catalog.data.defects.length,25)
  }
})
for(const d of blindDefects.filter(d=>!d.observations.some(o=>o.path.startsWith("ui.")))) test("BLIND-MANIFEST: "+d.id+" reproduces the deliberate discrepancy (developer-only)",async()=>{
  assert.equal((await candidate({operation:"reset"})).status,200)
  const outputs=[]
  for(const step of d.steps) outputs.push(await candidate(step))
  const last=outputs.at(-1)
  const result={status:last.status,data:last.data,state:last.data.state,overlap:outputs.length>1&&outputs[0].data?.items?.some(a=>last.data?.items?.some(b=>a.id===b.id))}
  for(const o of d.observations){
    assert.notDeepEqual(o.actual,o.expected)
    assert.deepEqual(pathValue(result,o.path),o.actual,d.id+" "+o.path)
  }
})
test("BLIND-ISOLATION: evidence, real bank, other users, QA workspace and reset",async()=>{
  await candidate({operation:"reset"})
  const before=await req("/api/accounts",learner)
  const requirement=await req("/api/qa",learner,{action:"requirement.create",title:"Candidate requirements",specification:"Test expected behavior"})
  assert.equal(requirement.status,200)
  const accepted=await candidate({operation:"transfer",amount:"12.34",idempotencyKey:"control"})
  assert.equal(accepted.status,201)
  assert.equal(accepted.data.state.balances.EUR,"987.66")
  assert.equal(accepted.data.state.balances.recipientEUR,"12.34")
  const id=accepted.meta.requestId
  assert.equal((await candidate()).data.state.balances.EUR,"987.66")
  assert.equal((await candidate(undefined,other)).data.state.balances.EUR,"1000.00")
  assert.deepEqual((await req("/api/accounts",learner)).data,before.data)
  const trace=await req("/api/trace?requestId="+id,learner)
  assert.equal(trace.status,200)
  assert.ok(JSON.stringify(trace.data).includes(id))
  const foreign=await req("/api/logs?requestId="+id,other)
  assert.equal(foreign.data.length,0)
  await candidate({operation:"reset"})
  assert.equal((await candidate()).data.state.balances.EUR,"1000.00")
  assert.ok((await candidate()).data.calls.some(c=>c.requestId===id))
  assert.ok(JSON.stringify((await req("/api/qa",learner)).data).includes(requirement.data.id))
  const malformed=await candidate({operation:"transfer",amount:"10",idempotencyKey:"no",userId:"foreign"})
  assert.equal(malformed.status,400)
  assert.equal((await candidate()).data.state.balances.EUR,"1000.00")
})
test("BLIND-CONTROLS: valid positive controls and rejected malformed requests",async()=>{
  await candidate({operation:"reset"})
  assert.equal((await candidate({operation:"payment",amount:"10",idempotencyKey:"control"})).status,201)
  assert.equal((await candidate({operation:"payment",amount:"10",idempotencyKey:"control"})).data.state.balances.EUR,"990.00")
  assert.equal((await candidate({operation:"exchange",amount:"10",idempotencyKey:"control"})).data.received,"10.89")
  assert.equal((await candidate({operation:"transfer",amount:"-1",idempotencyKey:"invalid"})).status,400)
  assert.equal((await candidate({operation:"demo.update",identity:"editor",resource:"own",note:"updated"})).data.note,"updated")
  assert.equal((await candidate({operation:"demo.read",identity:"editor",resource:"own"})).data.note,"updated")
})

const v2=(body,cookie=learner)=>req("/api/candidate?revision=candidate-v2",cookie,body)
test("REVISIONS-ACCESS: version aliases, scope, build metadata and catalog role guard",async()=>{
  assert.equal((await req("/api/candidate?revision=bad",learner)).status,400)
  assert.equal((await req("/api/candidate?revision=candidate-v1&revision=candidate-v2",learner)).status,400)
  const fresh=await v2()
  assert.equal(fresh.data.revision,"candidate-v2")
  assert.equal(fresh.data.build.environment,"LOCAL")
  assert.equal(fresh.data.state.balances.EUR,"1000.00")
  assert.equal((await req("/api/candidate?view=catalog&revision=candidate-v2",learner)).status,403)
  assert.equal((await req("/api/candidate?view=catalog&revision=candidate-v2",admin)).status,403)
  const key=await req("/api/candidate?view=catalog&revision=candidate-v2",mentor)
  assert.equal(key.status,200)
  assert.deepEqual(key.data.defects.map(x=>x.id),blindDefects.filter(x=>!correctedInV2.has(x.id)).map(x=>x.id))
  assert.ok(!JSON.stringify(fresh.data).includes("BL-01"))
})
for(const d of blindDefects.filter(d=>!d.observations.some(o=>o.path.startsWith("ui.")))) test("REVISIONS-MANIFEST: "+d.id+" version contract (developer-only)",async()=>{
  assert.equal((await v2({operation:"reset"})).status,200)
  const outputs=[]
  for(const step of d.steps) outputs.push(await v2(step))
  const last=outputs.at(-1)
  assert.equal(last.data.revision,"candidate-v2")
  const values={status:last.status,data:last.data,state:last.data.state,overlap:outputs.length>1&&outputs[0].data?.items?.some(a=>last.data?.items?.some(b=>a.id===b.id))}
  for(const o of d.observations)assert.deepEqual(pathValue(values,o.path),correctedInV2.has(d.id)?o.expected:o.actual,d.id)
})
test("REVISIONS-ISOLATION: version switch, reset and historical Request ID remain isolated",async()=>{
  await candidate({operation:"reset"})
  await v2({operation:"reset"})
  const cmd={operation:"transfer",amount:"12.34",idempotencyKey:"version-proof"}
  const first=await candidate(cmd)
  assert.equal(first.data.state.balances.EUR,"987.66")
  assert.equal((await v2()).data.state.balances.EUR,"1000.00")
  const second=await v2(cmd)
  assert.equal(second.data.state.balances.EUR,"987.66")
  assert.notEqual(first.meta.requestId,second.meta.requestId)
  assert.equal((await v2(undefined,other)).data.state.balances.EUR,"1000.00")
  assert.equal((await candidate()).data.state.balances.EUR,"987.66")
  const snapshot=await v2()
  assert.ok(snapshot.data.calls.some(c=>c.requestId===second.meta.requestId&&c.revision==="candidate-v2"&&c.build.environment==="LOCAL"))
  assert.ok(!snapshot.data.calls.some(c=>c.requestId===first.meta.requestId))
  await v2({operation:"reset"})
  assert.equal((await v2()).data.state.balances.EUR,"1000.00")
  assert.equal((await candidate()).data.state.balances.EUR,"987.66")
  assert.ok((await v2()).data.calls.some(c=>c.requestId===second.meta.requestId))
  const trace=await req("/api/trace?requestId="+second.meta.requestId,learner)
  assert.ok(JSON.stringify(trace.data).includes("candidate-v2"))
  assert.equal((await req("/api/logs?requestId="+second.meta.requestId,other)).data.length,0)
})
test("RETEST-EVIDENCE: original failure, newer real evidence after fix and exact command",async()=>{
  await candidate({operation:"reset"})
  await v2({operation:"reset"})
  const command={operation:"transfer",amount:"0",idempotencyKey:"retest"}
  const original=await candidate(command)
  assert.equal(original.status,201)
  const tooEarly=await v2(command)
  assert.equal(tooEarly.status,400)
  const qa=async(action,fields,cookie=learner)=>req("/api/qa",cookie,{action,...fields})
  async function make(action,fields){const r=await qa(action,fields);assert.equal(r.status,200,JSON.stringify(r));return r.data}
  const requirement=await make("requirement.create",{title:"Version workflow manual",specification:"Validate same request in newer version"})
  const tc=await make("case.create",{requirementId:requirement.id,title:"Version workflow test",steps:"Compare command",expected:"Follow contract",priority:"HIGH"})
  const r1=await make("release.create",{title:"candidate-v1"})
  const r2=await make("release.create",{title:"candidate-v2"})
  const run1=await make("run.create",{title:"Initial test",environment:"LOCAL",releaseId:r1.id})
  const result=await make("result.record",{runId:run1.id,caseId:tc.id,status:"FAILED",evidence:"Observed discrepancy",requestId:original.meta.requestId})
  const bug=await make("bug.create",{resultId:result.id,title:"Candidate issue",steps:"Replay request",expected:"Contract",actual:"Unexpected",severity:"HIGH"})
  await make("bug.status",{id:bug.id,status:"IN_PROGRESS"})
  await make("bug.status",{id:bug.id,status:"FIXED"})
  let tryNumber=0
  const record=async(requestId)=>{
    const run2=await make("run.create",{title:"Retest "+(++tryNumber),environment:"LOCAL",releaseId:r2.id})
    return make("result.record",{runId:run2.id,caseId:tc.id,status:"PASSED",evidence:"Manual retest evidence",requestId})
  }
  const verify=async(resultId)=>qa("bug.status",{id:bug.id,status:"VERIFIED",retestResultId:resultId})
  const oldResult=await record(tooEarly.meta.requestId)
  assert.equal((await verify(oldResult.id)).error,"CANDIDATE_RETEST_EVIDENCE_REQUIRED")
  const same=await candidate(command)
  assert.equal((await verify((await record(same.meta.requestId)).id)).error,"CANDIDATE_RETEST_EVIDENCE_REQUIRED")
  const wrong=await v2({...command,idempotencyKey:"different"})
  assert.equal((await verify((await record(wrong.meta.requestId)).id)).error,"CANDIDATE_RETEST_EVIDENCE_REQUIRED")
  const foreign=await v2(command,other)
  assert.equal((await verify((await record(foreign.meta.requestId)).id)).error,"CANDIDATE_RETEST_EVIDENCE_REQUIRED")
  const correct=await v2(command)
  assert.equal(correct.status,400)
  const verified=await verify((await record(correct.meta.requestId)).id)
  assert.equal(verified.status,200)
  assert.equal(verified.data.status,"VERIFIED")
})

test("RETEST-REOPEN: residual candidate failure is not a verified fix",async()=>{
  await candidate({operation:"reset"})
  await v2({operation:"reset"})
  const command={operation:"exchange",amount:"200",idempotencyKey:"residual"}
  const before=await candidate(command)
  const make=async(action,fields)=>{
    const result=await req("/api/qa",learner,{action,...fields})
    assert.equal(result.status,200,JSON.stringify(result));return result.data
  }
  const requirement=await make("requirement.create",{title:"Regression check",specification:"Compare actual result with contract"})
  const tc=await make("case.create",{requirementId:requirement.id,title:"Residual failure",steps:"Replay same request",expected:"Contract",priority:"HIGH"})
  const originalRun=await make("run.create",{title:"Residual v1",environment:"LOCAL"})
  const result=await make("result.record",{runId:originalRun.id,caseId:tc.id,status:"FAILED",evidence:"Unexpected result",requestId:before.meta.requestId})
  const bug=await make("bug.create",{resultId:result.id,title:"Unresolved discrepancy",steps:"Repeat",expected:"Contract",actual:"Unexpected",severity:"HIGH"})
  await make("bug.status",{id:bug.id,status:"IN_PROGRESS"})
  await make("bug.status",{id:bug.id,status:"FIXED"})
  const after=await v2(command)
  assert.equal(after.data.rate,before.data.rate)
  const run=await make("run.create",{title:"Residual v2",environment:"LOCAL"})
  const failed=await make("result.record",{runId:run.id,caseId:tc.id,status:"FAILED",evidence:"Still unexpected",requestId:after.meta.requestId})
  assert.equal((await req("/api/qa",learner,{action:"bug.status",id:bug.id,status:"VERIFIED",retestResultId:failed.id})).status,409)
  const reopened=await make("bug.status",{id:bug.id,status:"OPEN"})
  assert.equal(reopened.status,"OPEN")
})
