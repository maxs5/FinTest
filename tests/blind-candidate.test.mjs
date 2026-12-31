import {after,before,test} from "node:test"
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {createHash} from "node:crypto"
import {openLocalDatabase} from "../scripts/local-db.mjs"
import {makeHandler} from "../server/http.ts"
import {blindDefects} from "../server/blind-candidate-catalog.ts"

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
