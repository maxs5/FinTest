import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { readFile } from "node:fs/promises"
import { PGlite } from "@electric-sql/pglite"
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto"
import { makeHandler } from "../server/http.ts"

let pg, server, base
let alice, bob, aliceAccount, aliceRecipient, bobAccount
const endpoints = new Map()
const migrationNames = ["0001_create_schema_migrations", "0002_create_fintech_schema", "0003_create_lab_sessions","0004_create_payment_exchange_lab","0005_create_qa_workspace","0006_create_qa_access_oauth","0007_create_qa_team","0008_create_lab_events","0009_create_qa_practice"]
before(async () => {
  pg = new PGlite({ extensions: { pgcrypto } })
  await pg.waitReady
  for (const name of migrationNames) await pg.exec(await readFile(new URL("../database/migrations/"+name+".sql", import.meta.url),"utf8"))
  const db = {query:(sql,params)=>pg.query(sql,params),transaction:(fn)=>pg.transaction(tx=>fn(tx))}
  for (const name of ["auth","accounts","transactions","transfers","logs","cards","payments","exchange","scenarios","qa","reset","team","mentor","events","practice","sql-snapshot","trace","qa-checks","candidate"]) endpoints.set("/api/"+name,makeHandler(name,db,false,true))
  server = createServer((req,res)=>{
    const handler=endpoints.get(new URL(req.url,"http://localhost").pathname)
    if(!handler){res.statusCode=404;return res.end()}
    void handler(req,res)
  })
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve))
  base="http://127.0.0.1:"+server.address().port
})
after(async()=>{
  if(server) await new Promise(resolve=>server.close(resolve))
  if(pg) await pg.close()
})
async function request(path,{method="GET",cookie,body,headers={}}={}){
  const res=await fetch(base+path,{method,headers:{...headers,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})})
  return {status:res.status,headers:res.headers,body:await res.json(),cookie:res.headers.get("set-cookie")?.split(";")[0]}
}
const signup=(name)=>request("/api/auth",{method:"POST",body:{action:"register",email:name+"@example.test",password:"FakePassword123",name}})
const transfer=(cookie,overrides={})=>request("/api/transfers",{method:"POST",cookie,body:{sourceAccountId:aliceAccount.id,destinationAccountId:aliceRecipient.id,amount:"125.05",idempotencyKey:"first-transfer",description:"QA practice",...overrides}})
test("the nine migrations create actual practice, domain, session, team and event tables",async()=>{
  const {rows}=await pg.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")
  assert.equal(rows.length,34)
})
test("private signup, password hashing, cookie, and duplicate rejection",async()=>{
  const bad=await request("/api/auth",{method:"POST",body:{action:"register",email:"real@example.com",password:"FakePassword123",name:"Fake"}})
  assert.equal(bad.status,400)
  alice=await signup("alice");bob=await signup("bob")
  assert.equal(alice.status,201);assert.equal(bob.status,201)
  assert.match(alice.headers.get("set-cookie"),/HttpOnly; SameSite=Strict/)
  assert.notEqual(alice.cookie,bob.cookie)
  assert.equal((await signup("alice")).status,409)
  const {rows}=await pg.query("SELECT password_hash FROM users WHERE id=$1",[alice.body.data.id])
  assert.notEqual(rows[0].password_hash,"FakePassword123")
  const badLogin=await request("/api/auth",{method:"POST",body:{action:"login",email:"alice@example.test",password:"WrongPassword"}})
  assert.equal(badLogin.status,401)
  const login=await request("/api/auth",{method:"POST",body:{action:"login",email:"alice@example.test",password:"FakePassword123"}})
  assert.equal(login.status,200)
  assert.equal(login.body.data.id,alice.body.data.id)
})
test("accounts and recipients are real, scoped, and inaccessible anonymously",async()=>{
  assert.equal((await request("/api/accounts")).status,401)
  const a=await request("/api/accounts",{cookie:alice.cookie})
  const b=await request("/api/accounts",{cookie:bob.cookie})
  assert.equal(a.status,200);assert.equal(b.status,200)
  assert.equal(a.body.data.accounts.length,1);assert.equal(b.body.data.accounts.length,1)
  aliceAccount=a.body.data.accounts[0];bobAccount=b.body.data.accounts[0];aliceRecipient=a.body.data.recipients[0]
  assert.notEqual(aliceAccount.id,bobAccount.id)
  assert.equal(aliceAccount.balance,"100000.00000000")
  assert.equal(aliceAccount.available_balance,"100000.00000000")
  assert.equal(bobAccount.balance,"100000.00000000")
  assert.equal(bobAccount.available_balance,"100000.00000000")
  for(const [user,account] of [[alice,aliceAccount],[bob,bobAccount]]){
    const ledger=(await request("/api/transactions",{cookie:user.cookie})).body.data
    assert.equal(ledger.length,1)
    assert.equal(ledger[0].account_id,account.id)
    assert.equal(ledger[0].type,"DEPOSIT")
    assert.equal(ledger[0].direction,"CREDIT")
    assert.equal(ledger[0].amount,"100000.00000000")
    assert.equal(ledger[0].balance_after,"100000.00000000")
  }
  assert.ok(!JSON.stringify(a.body).includes(bobAccount.id))
})
test("BANK-FUNDS: a new learner can use all 100000 EUR, with exact ledger and insufficient funds enforcement",async()=>{
  const learner=await signup("large-balance")
  assert.equal(learner.status,201)
  const before=(await request("/api/accounts",{cookie:learner.cookie})).body.data
  const [account]=before.accounts,[recipient]=before.recipients
  const send=(amount,key)=>request("/api/transfers",{method:"POST",cookie:learner.cookie,body:{sourceAccountId:account.id,destinationAccountId:recipient.id,amount,idempotencyKey:key}})
  assert.equal((await send("100000.01","over")).status,409)
  const result=await send("100000.00","all-funds")
  assert.equal(result.status,201)
  assert.equal((await send("100000.00","all-funds")).status,200)
  assert.equal((await send("0.01","empty")).status,409)
  const after=(await request("/api/accounts",{cookie:learner.cookie})).body.data
  assert.equal(after.accounts[0].balance,"0.00000000")
  assert.equal(after.accounts[0].available_balance,"0.00000000")
  assert.equal((await pg.query("SELECT count(*)::int n FROM transfers WHERE source_account_id=$1",[account.id])).rows[0].n,1)
  assert.equal((await pg.query("SELECT balance::text FROM accounts WHERE id=$1",[recipient.id])).rows[0].balance,"100000.00000000")
  const ledger=(await pg.query("SELECT direction,amount::text FROM transactions WHERE reference=$1 ORDER BY direction",[result.body.data.id])).rows
  assert.deepEqual(ledger,[{direction:"CREDIT",amount:"100000.00000000"},{direction:"DEBIT",amount:"100000.00000000"}])
  assert.equal((await request("/api/accounts",{cookie:bob.cookie})).body.data.accounts[0].balance,"100000.00000000")
})
test("an invalid origin and foreign account are rejected without changing balances",async()=>{
  assert.equal((await request("/api/transfers",{method:"POST",cookie:alice.cookie,headers:{Origin:"https://unrelated.example"},body:{}})).status,403)
  assert.equal((await transfer(alice.cookie,{sourceAccountId:bobAccount.id})).status,404)
  assert.equal((await transfer(alice.cookie,{destinationAccountId:bobAccount.id})).status,404)
  assert.equal((await request("/api/accounts",{cookie:alice.cookie})).body.data.accounts[0].balance,"100000.00000000")
})
test("a completed transfer persists two ledger rows, exact debit/credit, and audit request ID",async()=>{
  const r=await transfer(alice.cookie);assert.equal(r.status,201)
  assert.equal(r.body.data.amount,"125.05000000")
  assert.equal(r.body.meta.requestId,r.headers.get("x-request-id"))
  const accounts=(await request("/api/accounts",{cookie:alice.cookie})).body.data.accounts
  assert.equal(accounts[0].balance,"99874.95000000")
  const {rows}=await pg.query("SELECT balance::text FROM accounts WHERE id=$1",[aliceRecipient.id])
  assert.equal(rows[0].balance,"125.05000000")
  const ledger=(await pg.query("SELECT direction,amount::text FROM transactions WHERE reference=$1 ORDER BY direction",[r.body.data.id])).rows
  assert.deepEqual(ledger.map(x=>x.direction),["CREDIT","DEBIT"])
  assert.ok(ledger.every(x=>x.amount==="125.05000000"))
  const logs=(await request("/api/logs",{cookie:alice.cookie})).body.data
  assert.equal(logs[0].metadata.requestId,r.body.meta.requestId)
  assert.equal(logs[0].entity_id,r.body.data.id)
  assert.equal((await request("/api/logs",{cookie:bob.cookie})).body.data.length,0)
})
test("replaying the same key is safe; conflicting payload is rejected",async()=>{
  const replay=await transfer(alice.cookie,{amount:"125.050"});assert.equal(replay.status,400)
  const r=await transfer(alice.cookie);assert.equal(r.status,200);assert.equal(r.body.data.replayed,true)
  assert.equal((await transfer(alice.cookie,{amount:"125.06"})).status,409)
  assert.equal((await request("/api/accounts",{cookie:alice.cookie})).body.data.accounts[0].balance,"99874.95000000")
  assert.equal((await pg.query("SELECT count(*)::int AS n FROM transfers WHERE source_account_id=$1",[aliceAccount.id])).rows[0].n,1)
})
test("boundary, malformed, and insufficient funds requests do not persist transfers",async()=>{
  for(const amount of ["0","-5","0.001","1e3","NaN","10000000000"]){
    assert.equal((await transfer(alice.cookie,{amount,idempotencyKey:"bad-"+amount})).status,400,amount)
  }
  assert.equal((await transfer(alice.cookie,{amount:"99874.96",idempotencyKey:"exceeds"})).status,409)
  assert.equal((await pg.query("SELECT count(*)::int AS n FROM transfers WHERE source_account_id=$1",[aliceAccount.id])).rows[0].n,1)
})
test("forced audit write failure rolls back debit, credit, transfer and ledger together",async()=>{
  await pg.exec("CREATE FUNCTION training_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test rollback'; END $$; CREATE TRIGGER training_fail_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION training_fail_audit()")
  try {
    const r=await transfer(alice.cookie,{amount:"10.00",idempotencyKey:"forced-rollback"})
    assert.equal(r.status,503)
    const {rows}=await pg.query("SELECT balance::text FROM accounts WHERE id=$1",[aliceAccount.id])
    assert.equal(rows[0].balance,"99874.95000000")
    assert.equal((await pg.query("SELECT count(*)::int AS n FROM transfers WHERE source_account_id=$1",[aliceAccount.id])).rows[0].n,1)
  }finally{await pg.exec("DROP TRIGGER training_fail_audit ON audit_log; DROP FUNCTION training_fail_audit()")}
})
test("session logout revokes server authorization",async()=>{
  assert.equal((await request("/api/auth",{method:"DELETE",cookie:alice.cookie})).status,200)
  assert.equal((await request("/api/accounts",{cookie:alice.cookie})).status,401)
  assert.equal((await request("/api/accounts",{cookie:bob.cookie})).status,200)
})

let payUser, payAccount, payCard, payRecord, exchangeRecord, otherCard
const post=(path,cookie,body)=>request(path,{method:"POST",cookie,body})
const cardUpdate=(action, extra={})=>post("/api/cards",payUser.cookie,{action,cardId:payCard.id,...extra})
const pay=(overrides={})=>post("/api/payments",payUser.cookie,{cardId:payCard.id,merchant:"Test merchant",amount:"25.50",idempotencyKey:"payment-one",...overrides})
const fx=(overrides={})=>post("/api/exchange",payUser.cookie,{sourceAccountId:payAccount.id,amount:"100.00",idempotencyKey:"fx-one",...overrides})
const balance=async(currency="EUR")=>(await request("/api/accounts",{cookie:payUser.cookie})).body.data.accounts.find(a=>a.currency===currency)?.balance
test("CARD-01: create synthetic virtual card; ownership and input validation",async()=>{
  payUser=await signup("payment-learner")
  payAccount=(await request("/api/accounts",{cookie:payUser.cookie})).body.data.accounts[0]
  const created=await post("/api/cards",payUser.cookie,{action:"create",accountId:payAccount.id,limit:"100.00"})
  assert.equal(created.status,201);payCard=created.body.data
  assert.match(payCard.last4,/^\d{4}$/);assert.equal(payCard.spending_limit,"100.00000000")
  const b=await post("/api/cards",bob.cookie,{action:"create",accountId:bobAccount.id,limit:"100.00"})
  assert.equal(b.status,201);otherCard=b.body.data
  assert.equal((await post("/api/cards",payUser.cookie,{action:"create",accountId:bobAccount.id,limit:"100.00"})).status,404)
  assert.equal((await cardUpdate("limit",{limit:"0"})).status,400)
  assert.equal((await post("/api/cards",payUser.cookie,{action:"freeze",cardId:otherCard.id})).status,404)
  assert.equal((await request("/api/cards",{cookie:payUser.cookie})).body.data.length,1)
  assert.equal((await request("/api/cards")).status,401)
})
test("CARD-02: freeze prevents purchase; unblock restores it",async()=>{
  assert.equal((await cardUpdate("freeze")).body.data.status,"FROZEN")
  assert.equal((await pay()).body.error,"CARD_NOT_ACTIVE")
  assert.equal(await balance(),"100000.00000000")
  assert.equal((await cardUpdate("unfreeze")).body.data.status,"ACTIVE")
})
test("PAY-01: 201 payment debits once, ledger and audit match",async()=>{
  const r=await pay();assert.equal(r.status,201);payRecord=r.body.data
  assert.equal(await balance(),"99974.50000000")
  const cards=(await request("/api/cards",{cookie:payUser.cookie})).body.data
  assert.equal(cards[0].daily_spent,"25.50000000")
  const ledger=(await request("/api/transactions",{cookie:payUser.cookie})).body.data.find(x=>x.reference===payRecord.id)
  assert.equal(ledger.amount,"25.50000000");assert.equal(ledger.direction,"DEBIT")
  const log=(await request("/api/logs",{cookie:payUser.cookie})).body.data.find(x=>x.entity_id===payRecord.id)
  assert.equal(log.metadata.requestId,r.headers.get("x-request-id"))
  assert.equal((await request("/api/payments",{cookie:payUser.cookie})).body.data[0].id,payRecord.id)
  assert.equal((await request("/api/payments",{cookie:bob.cookie})).body.data.length,0)
})
test("PAY-02: replay, conflict, foreign card and decimal boundaries",async()=>{
  const r=await pay();assert.equal(r.status,200);assert.equal(r.body.data.id,payRecord.id);assert.equal(r.body.data.replayed,true)
  assert.equal((await pay({amount:"25.51"})).status,409)
  assert.equal((await pay({cardId:otherCard.id,idempotencyKey:"foreign"})).status,404)
  for(const amount of ["0","-1","0.001","1e3"])assert.equal((await pay({amount,idempotencyKey:amount})).status,400)
  assert.equal(await balance(),"99974.50000000")
})
test("PAY-03: exact limit boundary, insufficient balance rollback and UTC reset",async()=>{
  assert.equal((await pay({amount:"74.51",idempotencyKey:"over"})).body.error,"DAILY_LIMIT_EXCEEDED")
  assert.equal((await pay({amount:"74.50",idempotencyKey:"at-limit"})).status,201)
  assert.equal((await pay({amount:"0.01",idempotencyKey:"after-limit"})).status,409)
  assert.equal(await balance(),"99900.00000000")
  await cardUpdate("limit",{limit:"200000.00"})
  assert.equal((await pay({amount:"99901.00",idempotencyKey:"insufficient"})).status,409)
  assert.equal((await request("/api/cards",{cookie:payUser.cookie})).body.data[0].daily_spent,"100.00000000")
  await pg.query("UPDATE cards SET spending_day=(NOW() AT TIME ZONE 'UTC')::date-1 WHERE id=$1",[payCard.id])
  assert.equal((await request("/api/cards",{cookie:payUser.cookie})).body.data[0].daily_spent,"0.00000000")
  assert.equal((await pay({amount:"1.00",idempotencyKey:"new-day"})).status,201)
  assert.equal((await request("/api/cards",{cookie:payUser.cookie})).body.data[0].daily_spent,"1.00000000")
})
test("FAULT-01: isolated one-shot response loss, committed payment recovered by replay",async()=>{
  const s=await post("/api/scenarios",payUser.cookie,{mode:"PAYMENT_RESPONSE_LOST"})
  assert.equal(s.status,200);assert.equal((await request("/api/scenarios",{cookie:bob.cookie})).body.data.mode,"NONE")
  const r=await pay({amount:"10.00",idempotencyKey:"lost"})
  assert.equal(r.status,503);assert.equal(r.body.error,"SIMULATED_RESPONSE_LOST")
  assert.equal(await balance(),"99889.00000000")
  const log=(await request("/api/logs",{cookie:payUser.cookie})).body.data.find(x=>x.metadata.requestId===r.headers.get("x-request-id"))
  assert.equal(log.metadata.simulatedResponseLoss,true)
  assert.equal((await request("/api/scenarios",{cookie:payUser.cookie})).body.data.mode,"NONE")
  const replay=await pay({amount:"10.00",idempotencyKey:"lost"})
  assert.equal(replay.status,200);assert.equal(replay.body.data.replayed,true)
  assert.equal(await balance(),"99889.00000000")
})
test("FX-01: fixed quote, exact fee and conversion, dual ledger",async()=>{
  const quote=(await request("/api/exchange",{cookie:payUser.cookie})).body.data.quote
  assert.equal(quote.rate,"1.1000000000");assert.equal(quote.fee_rate,"0.01000000")
  assert.equal((await fx({sourceAccountId:bobAccount.id})).status,404)
  const r=await fx();assert.equal(r.status,201);exchangeRecord=r.body.data
  assert.equal(exchangeRecord.fee,"1.00000000");assert.equal(exchangeRecord.received,"108.90000000")
  assert.equal(await balance(),"99789.00000000");assert.equal(await balance("USD"),"108.90000000")
  const rows=(await request("/api/transactions",{cookie:payUser.cookie})).body.data.filter(t=>t.reference===exchangeRecord.id)
  assert.deepEqual(rows.map(t=>t.direction).sort(),["CREDIT","DEBIT"])
  assert.equal((await request("/api/exchange",{cookie:bob.cookie})).body.data.history.length,0)
})
test("FX-02: replay and conflicting key, insufficient balance cannot credit destination",async()=>{
  const r=await fx();assert.equal(r.status,200);assert.equal(r.body.data.id,exchangeRecord.id)
  assert.equal((await fx({amount:"101.00"})).status,409)
  assert.equal((await fx({amount:"99790.00",idempotencyKey:"over"})).status,409)
  assert.equal(await balance(),"99789.00000000");assert.equal(await balance("USD"),"108.90000000")
  assert.equal((await request("/api/exchange",{cookie:payUser.cookie})).body.data.history.length,1)
})
test("FAULT-02: default deployed handler blocks scenario activation",async()=>{
  const handler=makeHandler("scenarios",{query:(sql,params)=>pg.query(sql,params),transaction:fn=>pg.transaction(tx=>fn(tx))},false)
  endpoints.set("/api/scenarios",handler)
  assert.equal((await post("/api/scenarios",payUser.cookie,{mode:"PAYMENT_RESPONSE_LOST"})).status,404)
})

test("PAY-04: audit failure rolls back balance, payment and daily limit",async()=>{
  const before=await balance(), cardsBefore=(await request("/api/cards",{cookie:payUser.cookie})).body.data[0].daily_spent
  await pg.exec("CREATE FUNCTION fail_payment_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'payment audit rollback'; END $$; CREATE TRIGGER fail_payment_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail_payment_audit()")
  try{
    assert.equal((await pay({amount:"1.00",idempotencyKey:"pay-rollback"})).status,503)
    assert.equal(await balance(),before)
    assert.equal((await request("/api/cards",{cookie:payUser.cookie})).body.data[0].daily_spent,cardsBefore)
    assert.equal((await pg.query("SELECT count(*)::int n FROM payments WHERE idempotency_key LIKE '%:pay-rollback'")).rows[0].n,0)
  }finally{await pg.exec("DROP TRIGGER fail_payment_audit ON audit_log; DROP FUNCTION fail_payment_audit()")}
})
test("FX-03: failed exchange cannot create ledger rows or partial credit",async()=>{
  const before=await balance(), usd=await balance("USD")
  await pg.exec("CREATE FUNCTION fail_fx_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'exchange audit rollback'; END $$; CREATE TRIGGER fail_fx_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail_fx_audit()")
  try{
    assert.equal((await fx({amount:"1.00",idempotencyKey:"fx-rollback"})).status,503)
    assert.equal(await balance(),before);assert.equal(await balance("USD"),usd)
    assert.equal((await request("/api/exchange",{cookie:payUser.cookie})).body.data.history.length,1)
  }finally{await pg.exec("DROP TRIGGER fail_fx_audit ON audit_log; DROP FUNCTION fail_fx_audit()")}
})
test("AUTH-02: hosted preview registration is disabled unless explicitly enabled",async()=>{
  const env=process.env.VERCEL_ENV,sign=process.env.FINTEST_ENABLE_PUBLIC_SIGNUP
  process.env.VERCEL_ENV="preview";delete process.env.FINTEST_ENABLE_PUBLIC_SIGNUP
  try{const r=await signup("blocked-preview");assert.equal(r.status,403);assert.equal(r.body.error,"PUBLIC_SIGNUP_DISABLED")}
  finally{if(env===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=env;if(sign===undefined)delete process.env.FINTEST_ENABLE_PUBLIC_SIGNUP;else process.env.FINTEST_ENABLE_PUBLIC_SIGNUP=sign}
})
test("API-01: OpenAPI exposes every implemented banking route and local incident contract",async()=>{
  const s=JSON.parse(await readFile(new URL("../public/openapi.json",import.meta.url),"utf8"))
  for(const route of endpoints.keys())assert.ok(s.paths[route],route)
  for(const route of ["cards","payments","exchange","scenarios","qa"]){
    assert.ok(s.paths["/api/"+route].get.responses[200])
    assert.ok(s.paths["/api/"+route].post.requestBody.content["application/json"].schema.$ref)
  }
  assert.equal(s.paths["/api/reset"].post.requestBody.content["application/json"].schema.properties.confirmation.const,"RESET_BANK")
})

let qaUser, otherQa, requirement, testCase, release, manualRun, failedResult, defect, retest, reportId
const qa=(action,body={},cookie=qaUser.cookie)=>post("/api/qa",cookie,{action,...body})
const workspace=async(cookie=qaUser.cookie)=>(await request("/api/qa",{cookie})).body.data
test("QA-01: private requirements and traceable case, reject foreign IDs and invalid input",async()=>{
  qaUser=await signup("qa-learner");otherQa=await signup("other-qa")
  assert.equal((await request("/api/qa")).status,401)
  const req=await qa("requirement.create",{title:"Payment replay",specification:"Repeated identical key does not debit twice."})
  assert.equal(req.status,200);requirement=req.body.data
  assert.equal(requirement.status,"DRAFT")
  assert.equal((await qa("requirement.status",{id:requirement.id,status:"READY"})).body.data.status,"READY")
  assert.equal((await qa("requirement.status",{id:requirement.id,status:"DRAFT"},otherQa.cookie)).status,404)
  const input={requirementId:requirement.id,title:"Replay payment",preconditions:"Active card",steps:"Send twice with same key",expected:"One debit",postconditions:"Use disposable session",priority:"HIGH",automationRef:"PAY-02: replay, conflict, foreign card and decimal boundaries"}
  assert.equal((await qa("case.create",input,otherQa.cookie)).status,404)
  const c=await qa("case.create",input);assert.equal(c.status,200);testCase=c.body.data
  assert.equal(testCase.requirement_id,requirement.id)
  assert.equal((await qa("case.create",input)).status,409)
  assert.equal((await qa("case.create",{...input,steps:""})).status,400)
  assert.equal((await workspace(otherQa.cookie)).requirements.length,0)
})
test("QA-02: release and run linkage, manual result and scoped duplicate protection",async()=>{
  release=(await qa("release.create",{title:"v0.3",notes:"Training release"})).body.data
  assert.equal((await qa("run.create",{title:"Foreign release",environment:"LOCAL",releaseId:release.id},otherQa.cookie)).status,404)
  manualRun=(await qa("run.create",{title:"Manual regression",environment:"LOCAL",releaseId:release.id})).body.data
  const requestId="abc12345-1234-1234-1234-123456789abc"
  const bad=await qa("result.record",{runId:manualRun.id,caseId:testCase.id,status:"FAILED",evidence:""})
  assert.equal(bad.status,400)
  const result=await qa("result.record",{runId:manualRun.id,caseId:testCase.id,status:"FAILED",evidence:"Observed two debits in training defect",requestId})
  assert.equal(result.status,200);failedResult=result.body.data
  assert.equal(failedResult.request_id,requestId)
  assert.equal((await qa("result.record",{runId:manualRun.id,caseId:testCase.id,status:"PASSED",evidence:"Claim"})).status,409)
  assert.equal((await qa("result.record",{runId:manualRun.id,caseId:testCase.id,status:"FAILED",evidence:"Foreign"},otherQa.cookie)).status,404)
  const w=await workspace();assert.equal(w.runs[0].release_id,release.id);assert.equal(w.results[0].case_id,testCase.id)
  const logs=(await request("/api/logs",{cookie:qaUser.cookie})).body.data
  assert.ok(logs.some(l=>l.metadata.requestId===result.headers.get("x-request-id")))
})
test("QA-03: defect cannot verify without later passed retest of the same case",async()=>{
  const b=await qa("bug.create",{resultId:failedResult.id,title:"Duplicate debit",steps:"Send twice",expected:"Single debit",actual:"Two debits",severity:"HIGH"})
  assert.equal(b.status,200);defect=b.body.data
  assert.equal((await qa("bug.status",{id:defect.id,status:"VERIFIED"})).status,409)
  assert.equal((await qa("bug.status",{id:defect.id,status:"IN_PROGRESS"})).status,200)
  assert.equal((await qa("bug.status",{id:defect.id,status:"FIXED"})).status,200)
  assert.equal((await qa("bug.status",{id:defect.id,status:"VERIFIED",retestResultId:failedResult.id})).status,409)
  const run=(await qa("run.create",{title:"Retest",environment:"LOCAL",releaseId:release.id})).body.data
  retest=(await qa("result.record",{runId:run.id,caseId:testCase.id,status:"PASSED",evidence:"One debit; balance matches SQL"})).body.data
  assert.equal((await qa("bug.create",{resultId:retest.id,title:"Invalid bug",steps:"x",expected:"y",actual:"z",severity:"LOW"})).status,409)
  assert.equal((await qa("bug.status",{id:defect.id,status:"VERIFIED",retestResultId:retest.id})).body.data.status,"VERIFIED")
  assert.equal((await workspace()).bugs[0].retest_result_id,retest.id)
})
test("QA-04: imported results link by exact ref; conflict and invalid reports do not change workspace",async()=>{
  const report={runId:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",suite:"regression",environment:"local-disposable-pglite",checks:[{name:testCase.automation_ref,status:"passed",durationMs:12.5},{name:"unmapped check",status:"failed",error:"actual failure",durationMs:8}]}
  const res=await qa("report.import",{report,releaseId:release.id})
  assert.equal(res.status,200);reportId=res.body.data.id;assert.equal(res.body.data.source,"IMPORTED")
  const w=await workspace(),rows=w.results.filter(r=>r.run_id===reportId)
  assert.equal(rows.length,2);assert.equal(rows.find(r=>r.title===testCase.automation_ref).case_id,testCase.id)
  assert.equal(rows.find(r=>r.title==="unmapped check").case_id,null)
  assert.equal((await qa("report.import",{report,releaseId:release.id})).body.data.replayed,true)
  assert.equal((await qa("report.import",{report:{...report,checks:[{name:"modified",status:"passed"}]},releaseId:release.id})).status,409)
  assert.equal((await qa("report.import",{report:{...report,runId:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",checks:[{name:"duplicate",status:"passed"},{name:"duplicate",status:"failed"}]}})).status,400)
  assert.equal((await qa("result.record",{runId:reportId,caseId:testCase.id,status:"PASSED",evidence:"tamper"})).status,409)
  assert.equal((await workspace()).runs.length,w.runs.length)
  assert.equal((await workspace(otherQa.cookie)).results.length,0)
})

let resetOld, resetFresh, resetReceipt, resetKey, resetDocSnapshot
const reset=(cookie,overrides={})=>post("/api/reset",cookie,{confirmation:"RESET_BANK",idempotencyKey:resetKey,...overrides})
test("RESET-01: explicit confirmation and authenticated own learner only; reset preserves QA documentation and audit",async()=>{
  resetKey="reset-main"
  resetOld=(await request("/api/accounts",{cookie:qaUser.cookie})).body.data
  const a=resetOld.accounts[0],r=resetOld.recipients[0]
  const transferInput={sourceAccountId:a.id,destinationAccountId:r.id,amount:"10.00",idempotencyKey:"pre-reset-transfer"}
  const moved=await post("/api/transfers",qaUser.cookie,transferInput);assert.equal(moved.status,201)
  const c=await post("/api/cards",qaUser.cookie,{action:"create",accountId:a.id,limit:"100.00"});assert.equal(c.status,201)
  assert.equal((await post("/api/payments",qaUser.cookie,{cardId:c.body.data.id,merchant:"Reset fixture",amount:"5.00",idempotencyKey:"reset-payment"})).status,201)
  assert.equal((await post("/api/exchange",qaUser.cookie,{sourceAccountId:a.id,amount:"20.00",idempotencyKey:"reset-exchange"})).status,201)
  await pg.query("INSERT INTO lab_scenarios(user_id,mode) VALUES($1,'PAYMENT_RESPONSE_LOST')",[qaUser.body.data.id])
  const before=(await request("/api/accounts",{cookie:qaUser.cookie})).body.data, otherBank=(await request("/api/accounts",{cookie:bob.cookie})).body.data
  resetDocSnapshot=await workspace()
  assert.equal((await reset(undefined)).status,401)
  assert.equal((await request("/api/reset",{cookie:qaUser.cookie})).status,405)
  assert.equal((await reset(qaUser.cookie,{confirmation:"wrong"})).status,400)
  assert.equal((await reset(qaUser.cookie,{userId:bob.body.data.id})).status,400)
  assert.equal((await request("/api/reset",{method:"POST",cookie:qaUser.cookie,headers:{Origin:"https://foreign.example"},body:{confirmation:"RESET_BANK",idempotencyKey:resetKey}})).status,403)
  assert.deepEqual((await request("/api/accounts",{cookie:qaUser.cookie})).body.data,before)
  const z=await reset(qaUser.cookie);assert.equal(z.status,200);assert.equal(z.body.data.replayed,false);resetReceipt=z.body.data
  resetFresh=(await request("/api/accounts",{cookie:qaUser.cookie})).body.data
  assert.equal(resetFresh.accounts.length,1);assert.equal(resetFresh.accounts[0].balance,"100000.00000000");assert.equal(resetFresh.accounts[0].available_balance,"100000.00000000")
  assert.notEqual(resetFresh.accounts[0].id,a.id);assert.notEqual(resetFresh.recipients[0].id,r.id)
  assert.equal((await pg.query("SELECT balance::text FROM accounts WHERE id=$1",[resetFresh.recipients[0].id])).rows[0].balance,"0.00000000")
  assert.deepEqual((await request("/api/accounts",{cookie:bob.cookie})).body.data,otherBank)
  assert.deepEqual(await workspace(),resetDocSnapshot)
  for(const path of ["/api/cards","/api/payments"]){assert.deepEqual((await request(path,{cookie:qaUser.cookie})).body.data,[])}
  assert.deepEqual((await request("/api/exchange",{cookie:qaUser.cookie})).body.data.history,[])
  const txs=(await request("/api/transactions",{cookie:qaUser.cookie})).body.data;assert.equal(txs.length,1);assert.equal(txs[0].type,"DEPOSIT");assert.equal(txs[0].amount,"100000.00000000");assert.equal(txs[0].balance_after,"100000.00000000")
  assert.equal((await pg.query("SELECT count(*)::int n FROM lab_scenarios WHERE user_id=$1",[qaUser.body.data.id])).rows[0].n,0)
  assert.equal((await pg.query("SELECT count(*)::int n FROM transfers WHERE source_account_id=$1",[a.id])).rows[0].n,0)
  const logs=(await request("/api/logs",{cookie:qaUser.cookie})).body.data
  assert.ok(logs.some(l=>l.entity_id===moved.body.data.id));assert.ok(logs.some(l=>l.action==="BANK_RESET"&&l.entity_id===resetReceipt.resetId&&l.metadata.requestId===z.headers.get("x-request-id")))
  assert.equal((await post("/api/transfers",qaUser.cookie,transferInput)).status,404)
  assert.equal((await post("/api/payments",qaUser.cookie,{cardId:c.body.data.id,merchant:"Reset fixture",amount:"5.00",idempotencyKey:"reset-payment"})).status,404)
})
test("RESET-02: replay cannot wipe a newly created transaction, concurrent identical resets apply once",async()=>{
  const a=resetFresh.accounts[0],r=resetFresh.recipients[0]
  assert.equal((await post("/api/transfers",qaUser.cookie,{sourceAccountId:a.id,destinationAccountId:r.id,amount:"5.00",idempotencyKey:"after-reset-transfer"})).status,201)
  const replay=await reset(qaUser.cookie);assert.equal(replay.status,200);assert.equal(replay.body.data.replayed,true);assert.equal(replay.body.data.resetId,resetReceipt.resetId)
  assert.equal((await request("/api/accounts",{cookie:qaUser.cookie})).body.data.accounts[0].balance,"99995.00000000")
  const two=await Promise.all([reset(qaUser.cookie,{idempotencyKey:"concurrent-reset"}),reset(qaUser.cookie,{idempotencyKey:"concurrent-reset"})])
  assert.deepEqual(two.map(v=>v.status),[200,200]);assert.deepEqual(two.map(v=>v.body.data.replayed).sort(),[false,true]);assert.equal(two[0].body.data.resetId,two[1].body.data.resetId)
  assert.deepEqual(await workspace(),resetDocSnapshot)
})
test("RESET-03: audit failure rolls every change back",async()=>{
  const before=(await request("/api/accounts",{cookie:qaUser.cookie})).body.data
  await pg.exec("CREATE FUNCTION fail_bank_reset() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='BANK_RESET' THEN RAISE EXCEPTION 'forced reset rollback'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_bank_reset BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail_bank_reset()")
  try{
    assert.equal((await reset(qaUser.cookie,{idempotencyKey:"failed-reset"})).status,503)
    assert.deepEqual((await request("/api/accounts",{cookie:qaUser.cookie})).body.data,before)
    assert.deepEqual(await workspace(),resetDocSnapshot)
    assert.equal((await pg.query("SELECT count(*)::int n FROM audit_log WHERE action='BANK_RESET' AND metadata->>'idempotencyKey'='failed-reset'")).rows[0].n,0)
  }finally{await pg.exec("DROP TRIGGER fail_bank_reset ON audit_log; DROP FUNCTION fail_bank_reset()")}
})
test("RESET-04: corrupted recipient mapping cannot delete another learner's account",async()=>{
  const own=(await request("/api/accounts",{cookie:qaUser.cookie})).body.data
  const other=(await request("/api/accounts",{cookie:bob.cookie})).body.data
  await pg.query("UPDATE lab_recipients SET account_id=$2 WHERE user_id=$1",[qaUser.body.data.id,other.accounts[0].id])
  try{assert.equal((await reset(qaUser.cookie,{idempotencyKey:"bad-recipient"})).status,409);assert.deepEqual((await request("/api/accounts",{cookie:bob.cookie})).body.data,other)}
  finally{await pg.query("UPDATE lab_recipients SET account_id=$2 WHERE user_id=$1",[qaUser.body.data.id,own.recipients[0].id])}
  assert.deepEqual((await request("/api/accounts",{cookie:qaUser.cookie})).body.data,own)
})

let teamOwner, mentorUser, invitedLearner, secondLearner, assignedCase, mentorComment
const team=(cookie,action,input={})=>post("/api/team",cookie,{action,...input})
const review=(cookie,action,input={})=>post("/api/mentor",cookie,{action,...input})
async function registerInvite(email,code){
  return request("/api/auth",{method:"POST",body:{action:"register",email,password:"SyntheticTeamPassword123",name:email.split("@")[0],inviteCode:code}})
}
test("TEAM-01: administrator explicitly bootstrapped; ordinary signup cannot elevate; no sensitive metadata",async()=>{
  const {createHash,randomBytes}=await import("node:crypto")
  const code=randomBytes(32).toString("hex")
  await pg.query("INSERT INTO qa_invites(code_hash,email,role,expires_at) VALUES($1,'owner@example.test','ADMIN',NOW()+INTERVAL '1 hour')",[createHash("sha256").update(code).digest("hex")])
  teamOwner=await registerInvite("owner@example.test",code)
  assert.equal(teamOwner.status,201);assert.equal(teamOwner.body.data.role,"ADMIN")
  const spoof=await request("/api/auth",{method:"POST",body:{action:"register",email:"spoof@example.test",password:"SyntheticTeamPassword123",name:"Spoof",role:"ADMIN"}})
  assert.equal(spoof.status,201);assert.equal(spoof.body.data.role,"LEARNER")
  assert.equal((await request("/api/team",{cookie:spoof.cookie})).status,403)
  assert.equal((await team(spoof.cookie,"invite.create",{email:"x@example.test",role:"LEARNER"})).status,403)
  assert.equal((await team(teamOwner.cookie,"invite.create",{email:"x@example.test",role:"ADMIN"})).status,400)
  assert.equal((await team(teamOwner.cookie,"member.status",{id:teamOwner.body.data.id,status:"BLOCKED"})).status,403)
  const overview=await request("/api/team",{cookie:teamOwner.cookie});assert.equal(overview.status,200)
  assert.ok(overview.body.data.members.some(x=>x.role==="ADMIN"))
  assert.ok(!JSON.stringify(overview.body).includes("password_hash")&&!JSON.stringify(overview.body).includes("code_hash")&&!JSON.stringify(overview.body).includes(code))
})
test("TEAM-02: one-time role-bound invitations, revoke and wrong email rejected",async()=>{
  const issue=(email,role)=>team(teamOwner.cookie,"invite.create",{email,role})
  const issued=await issue("mentor@example.test","MENTOR");assert.equal(issued.status,200);assert.equal(issued.body.data.role,"MENTOR")
  const c=issued.body.data.code;assert.match(c,/^[a-f0-9]{64}$/)
  assert.equal((await registerInvite("wrong@example.test",c)).status,403)
  mentorUser=await registerInvite("mentor@example.test",c);assert.equal(mentorUser.status,201);assert.equal(mentorUser.body.data.role,"MENTOR")
  assert.equal((await registerInvite("mentor@example.test",c)).status,403)
  const learner=await issue("assigned@example.test","LEARNER");invitedLearner=await registerInvite("assigned@example.test",learner.body.data.code)
  const other=await issue("unassigned@example.test","LEARNER");secondLearner=await registerInvite("unassigned@example.test",other.body.data.code)
  assert.equal(invitedLearner.status,201);assert.equal(secondLearner.status,201)
  const revoke=await issue("revoked@example.test","LEARNER")
  assert.equal((await team(teamOwner.cookie,"invite.revoke",{id:revoke.body.data.id})).status,200)
  assert.equal((await registerInvite("revoked@example.test",revoke.body.data.code)).status,403)
  assert.equal((await request("/api/team",{cookie:mentorUser.cookie})).status,403)
  const v=await request("/api/team",{cookie:teamOwner.cookie});assert.ok(!JSON.stringify(v.body).includes(c));assert.ok(v.body.data.invites.some(x=>x.revoked_at))
})
test("MENTOR-01: mentor assigned only and cannot mutate student records",async()=>{
  const m=mentorUser.body.data.id,l=invitedLearner.body.data.id,b=secondLearner.body.data.id
  assert.equal((await review(mentorUser.cookie,"workspace.read",{learnerId:l})).status,404)
  assert.equal((await review(teamOwner.cookie,"workspace.read",{learnerId:l})).status,403)
  assert.equal((await team(teamOwner.cookie,"mentor.assign",{mentorId:l,learnerId:m})).status,400)
  assert.equal((await team(teamOwner.cookie,"mentor.assign",{mentorId:m,learnerId:l})).status,200)
  const own=(await request("/api/mentor",{cookie:mentorUser.cookie})).body.data
  assert.deepEqual(own.learners.map(x=>x.id),[l])
  const req=await qa("requirement.create",{title:"Assigned requirement",specification:"Mentor can read"},invitedLearner.cookie)
  assignedCase=(await qa("case.create",{requirementId:req.body.data.id,title:"Assigned test",steps:"Run test",expected:"PASS",priority:"HIGH"},invitedLearner.cookie)).body.data
  const otherReq=await qa("requirement.create",{title:"Private other requirement",specification:"Confidential"},secondLearner.cookie)
  const visible=await review(mentorUser.cookie,"workspace.read",{learnerId:l})
  assert.equal(visible.status,200);assert.equal(visible.body.data.workspace.cases[0].id,assignedCase.id)
  assert.ok(!JSON.stringify(visible.body).includes("Private other requirement"))
  assert.equal((await review(mentorUser.cookie,"workspace.read",{learnerId:b})).status,404)
  assert.equal((await qa("requirement.status",{id:req.body.data.id,status:"READY"},mentorUser.cookie)).status,404)
  assert.equal((await review(mentorUser.cookie,"comment.create",{learnerId:l,targetType:"requirement",targetId:otherReq.body.data.id,body:"Foreign"})).status,404)
  assert.equal((await review(invitedLearner.cookie,"workspace.read",{learnerId:b})).status,403)
})
test("MENTOR-02: comments target assigned artifacts; feedback only for learner; unassign removes access",async()=>{
  const m=mentorUser.body.data.id,l=invitedLearner.body.data.id
  assert.equal((await review(mentorUser.cookie,"comment.create",{learnerId:l,targetType:"case",targetId:assignedCase.id,body:" "})).status,400)
  const c=await review(mentorUser.cookie,"comment.create",{learnerId:l,targetType:"case",targetId:assignedCase.id,body:"Add a boundary check"})
  assert.equal(c.status,200);mentorComment=c.body.data
  const learnerView=await request("/api/mentor",{cookie:invitedLearner.cookie})
  assert.equal(learnerView.body.data.comments[0].id,mentorComment.id)
  assert.equal((await request("/api/mentor",{cookie:secondLearner.cookie})).body.data.comments.length,0)
  assert.equal((await review(mentorUser.cookie,"workspace.read",{learnerId:l})).body.data.comments[0].body,"Add a boundary check")
  assert.equal((await team(teamOwner.cookie,"mentor.unassign",{mentorId:m,learnerId:l})).status,200)
  assert.equal((await review(mentorUser.cookie,"workspace.read",{learnerId:l})).status,404)
  assert.equal((await review(mentorUser.cookie,"comment.create",{learnerId:l,targetType:"case",targetId:assignedCase.id,body:"After unassign"})).status,404)
  assert.equal((await request("/api/mentor",{cookie:invitedLearner.cookie})).body.data.comments[0].id,mentorComment.id)
})
test("TEAM-03: block revokes sessions, unblocking requires a new login; owner protected",async()=>{
  const id=invitedLearner.body.data.id
  assert.equal((await team(teamOwner.cookie,"member.status",{id,status:"BLOCKED"})).status,200)
  assert.equal((await request("/api/accounts",{cookie:invitedLearner.cookie})).status,401)
  const login=()=>request("/api/auth",{method:"POST",body:{action:"login",email:"assigned@example.test",password:"SyntheticTeamPassword123"}})
  assert.equal((await login()).status,401)
  assert.equal((await team(teamOwner.cookie,"member.status",{id,status:"ACTIVE"})).status,200)
  assert.equal((await request("/api/accounts",{cookie:invitedLearner.cookie})).status,401)
  const newLogin=await login();assert.equal(newLogin.status,200);assert.equal(newLogin.body.data.role,"LEARNER")
  assert.equal((await request("/api/mentor",{cookie:newLogin.cookie})).body.data.comments[0].id,mentorComment.id)
  assert.equal((await request("/api/team",{cookie:teamOwner.cookie})).status,200)
})

let eventUser,eventOther,bankEvent,eventQueue
const eventAction=(cookie,eventId,action,mode,key)=>post("/api/events",cookie,{eventId,action,mode,idempotencyKey:key})
const events=async(cookie)=>(await request("/api/events",{cookie})).body.data
test("EVENT-01: bank operation atomically persists one outbox event with source request ID",async()=>{
  eventUser=await signup("event-learner");eventOther=await signup("event-other")
  const {accounts,recipients}=(await request("/api/accounts",{cookie:eventUser.cookie})).body.data
  eventQueue={sourceAccountId:accounts[0].id,destinationAccountId:recipients[0].id,amount:"11.50",idempotencyKey:"event-transfer"}
  const moved=await post("/api/transfers",eventUser.cookie,eventQueue);assert.equal(moved.status,201)
  const queue=await events(eventUser.cookie);assert.equal(queue.events.length,1);bankEvent=queue.events[0]
  assert.equal(bankEvent.operation_id,moved.body.data.id);assert.equal(bankEvent.source_request_id,moved.headers.get("x-request-id"));assert.equal(bankEvent.status,"WAITING");assert.equal(bankEvent.attempts,0);assert.deepEqual(queue.notifications,[])
  assert.equal((await post("/api/transfers",eventUser.cookie,eventQueue)).status,200)
  assert.equal((await events(eventUser.cookie)).events.length,1)
  assert.deepEqual((await events(eventOther.cookie)).events,[])
  assert.equal((await request("/api/events")).status,401)
  assert.equal((await eventAction(eventOther.cookie,bankEvent.id,"PROCESS","SUCCESS","foreign")).status,404)
  const before=(await request("/api/accounts",{cookie:eventUser.cookie})).body.data
  await pg.exec("CREATE FUNCTION fail_outbox() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'queue insert failed'; END $$; CREATE TRIGGER fail_outbox BEFORE INSERT ON lab_events FOR EACH ROW EXECUTE FUNCTION fail_outbox()")
  try{
    assert.equal((await post("/api/transfers",eventUser.cookie,{...eventQueue,idempotencyKey:"failed-publish"})).status,503)
    assert.deepEqual((await request("/api/accounts",{cookie:eventUser.cookie})).body.data,before)
    assert.equal((await events(eventUser.cookie)).events.length,1)
  }finally{await pg.exec("DROP TRIGGER fail_outbox ON lab_events; DROP FUNCTION fail_outbox()")}
})
test("EVENT-02: failed consumer attempts, idempotent retry, dead letter and explicit redrive",async()=>{
  const first=await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SIMULATE_FAILURE","f1");assert.equal(first.status,200);assert.equal(first.body.data.status,"RETRY");assert.equal(first.body.data.attempts,1)
  const same=await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SIMULATE_FAILURE","f1");assert.equal(same.body.data.replayed,true);assert.equal(same.body.data.attempts,1)
  assert.equal((await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SUCCESS","f1")).status,409)
  assert.equal((await eventAction(eventUser.cookie,bankEvent.id,"REQUEUE","NONE","premature")).status,409)
  assert.equal((await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SIMULATE_FAILURE","f2")).body.data.attempts,2)
  const third=await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SIMULATE_FAILURE","f3");assert.equal(third.body.data.status,"DEAD");assert.equal(third.body.data.attempts,3)
  assert.equal((await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SUCCESS","dead")).status,409)
  assert.equal((await events(eventUser.cookie)).notifications.length,0)
  const reset=await eventAction(eventUser.cookie,bankEvent.id,"REQUEUE","NONE","redrive");assert.equal(reset.body.data.status,"WAITING");assert.equal(reset.body.data.attempts,0)
  assert.equal((await events(eventUser.cookie)).attempts.length,4)
})
test("EVENT-03: successful consumer attempts persist one notification and correlation logs; replay is harmless",async()=>{
  const success=await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SUCCESS","success");assert.equal(success.body.data.status,"PROCESSED");assert.equal(success.body.data.attempts,1)
  const a=await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SUCCESS","success");assert.equal(a.body.data.replayed,true)
  const b=await eventAction(eventUser.cookie,bankEvent.id,"PROCESS","SUCCESS","again");assert.equal(b.body.data.replayed,true)
  const queue=await events(eventUser.cookie);assert.equal(queue.notifications.length,1);assert.equal(queue.notifications[0].event_id,bankEvent.id)
  const log=(await request("/api/logs?requestId="+bankEvent.source_request_id,{cookie:eventUser.cookie})).body.data
  assert.ok(log.some(l=>l.action==="TRANSFER_COMPLETED"&&l.metadata.requestId===bankEvent.source_request_id))
  assert.ok(log.some(l=>l.action==="EVENT_PROCESSED"&&l.metadata.requestId===success.headers.get("x-request-id")&&l.metadata.sourceRequestId===bankEvent.source_request_id))
  assert.equal((await request("/api/logs?requestId="+bankEvent.source_request_id+"&action=EVENT_RETRY",{cookie:eventUser.cookie})).body.data.length,2)
  assert.equal((await request("/api/logs?requestId="+bankEvent.source_request_id,{cookie:eventOther.cookie})).body.data.length,0)
  assert.equal((await request("/api/logs?requestId=bogus",{cookie:eventUser.cookie})).status,400)
})
test("EVENT-04: payment and FX publish distinct events; reset clears queue and notifications but not audit",async()=>{
  const acc=(await request("/api/accounts",{cookie:eventUser.cookie})).body.data.accounts[0]
  const card=await post("/api/cards",eventUser.cookie,{action:"create",accountId:acc.id,limit:"40.00"});assert.equal(card.status,201)
  const paid=await post("/api/payments",eventUser.cookie,{cardId:card.body.data.id,merchant:"Event test",amount:"2.50",idempotencyKey:"event-payment"});assert.equal(paid.status,201)
  const fx=await post("/api/exchange",eventUser.cookie,{sourceAccountId:acc.id,amount:"5.00",idempotencyKey:"event-fx"});assert.equal(fx.status,201)
  const q=await events(eventUser.cookie);assert.equal(q.events.length,3);assert.ok(q.events.some(e=>e.event_type==="PAYMENT_COMPLETED"&&e.operation_id===paid.body.data.id));assert.ok(q.events.some(e=>e.event_type==="EXCHANGE_COMPLETED"&&e.operation_id===fx.body.data.id))
  assert.equal((await post("/api/reset",eventUser.cookie,{confirmation:"RESET_BANK",idempotencyKey:"event-reset"})).status,200)
  const after=await events(eventUser.cookie);assert.deepEqual(after.events,[]);assert.deepEqual(after.attempts,[]);assert.deepEqual(after.notifications,[])
  assert.ok((await request("/api/logs?requestId="+bankEvent.source_request_id,{cookie:eventUser.cookie})).body.data.some(l=>l.action==="EVENT_PROCESSED"))
})

let practiceUser,practiceOther,practiceRequest,practiceResult,practiceBug
const practice=(cookie,taskKey,action,more={})=>post("/api/practice",cookie,{taskKey,action,...more})
const practices=async cookie=>(await request("/api/practice",{cookie})).body.data
test("PRACTICE-01: private task catalog, persisted start, strict input and isolated candidate state",async()=>{
  practiceUser=await signup("practice-qa");practiceOther=await signup("practice-other")
  const p=practiceUser.cookie,o=practiceOther.cookie
  assert.equal((await request("/api/practice")).status,401)
  assert.equal((await practices(p)).tasks.length,7)
  assert.equal((await practice(p,"INC-101","sandbox.run",{amount:"10",idempotencyKey:"p1"})).status,404)
  assert.equal((await practice(p,"invalid","start")).status,404)
  assert.equal((await practice(p,"INC-101","start",{userId:practiceOther.body.data.id})).status,400)
  assert.equal((await practice(p,"INC-101","start")).status,200)
  assert.equal((await practice(p,"INC-101","start")).status,200)
  assert.equal((await practices(p)).progress.length,1)
  assert.equal((await practices(o)).progress.length,0)
  assert.equal((await practice(p,"BANK-101","start")).status,200)
  assert.equal((await practice(p,"BANK-101","sandbox.run",{amount:"10",idempotencyKey:"p1"})).status,400)
  assert.equal((await practice(o,"INC-101","sandbox.reset")).status,404)
})
test("PRACTICE-02: candidate retry defect is real, traceable, and never touches bank or foreign workspace",async()=>{
  const p=practiceUser.cookie,o=practiceOther.cookie
  const before=await request("/api/accounts",{cookie:p})
  const req={amount:"10.00",idempotencyKey:"p1"}
  const a=await practice(p,"INC-101","sandbox.run",req)
  const b=await practice(p,"INC-101","sandbox.run",req)
  assert.equal(a.status,201);assert.equal(b.status,200)
  assert.equal(a.body.data.balance,"990.00");assert.equal(b.body.data.balance,"980.00")
  practiceRequest=b.headers.get("x-request-id")
  assert.equal(b.body.meta.requestId,practiceRequest)
  assert.equal((await practice(p,"INC-101","sandbox.run",{...req,amount:"11.00"})).status,409)
  assert.equal((await practice(p,"INC-101","sandbox.run",{amount:"0",idempotencyKey:"p2"})).status,400)
  const w=await practices(p);assert.equal(w.calls.length,4);assert.ok(w.calls.some(x=>x.request_id===practiceRequest&&x.http_status===200))
  assert.equal(w.progress.find(x=>x.task_key==="INC-101").balance_cents,98000)
  assert.deepEqual((await request("/api/accounts",{cookie:p})).body.data,before.body.data)
  assert.equal((await request("/api/transactions",{cookie:p})).body.data.length,1)
  assert.equal((await practices(o)).calls.length,0)
  assert.equal((await practice(o,"INC-101","start")).status,200)
  assert.equal((await practices(o)).progress[0].balance_cents,100000)
  assert.equal((await practice(p,"INC-101","sandbox.reset")).status,200)
  assert.equal((await practices(p)).calls.length,4)
  assert.equal((await practice(p,"INC-101","sandbox.run",req)).status,201)
  assert.equal((await practices(p)).progress.find(x=>x.task_key==="INC-101").generation,2)
})
test("PRACTICE-03: candidate exchange precision mismatch isolated, normal bank exchange still correct",async()=>{
  const p=practiceUser.cookie
  await practice(p,"INC-102","start")
  const a=await practice(p,"INC-102","sandbox.run",{amount:"1.50",idempotencyKey:"fx"})
  assert.equal(a.status,201);assert.equal(a.body.data.fee,"0.01");assert.equal(a.body.data.received,"1.64")
  const b=await practice(p,"INC-102","sandbox.run",{amount:"1.50",idempotencyKey:"fx"})
  assert.equal(b.status,200);assert.equal(b.body.data.balance,"998.50");assert.equal(b.body.data.receivedBalance,"1.64")
  const accounts=(await request("/api/accounts",{cookie:p})).body.data.accounts
  const actual=await post("/api/exchange",p,{amount:"1.50",sourceAccountId:accounts[0].id,idempotencyKey:"bank-precision"})
  assert.equal(actual.status,201);assert.equal(actual.body.data.fee,"0.02000000");assert.equal(actual.body.data.received,"1.63000000")
})
test("PRACTICE-04: submission requires own manual result and incident call plus linked bug; bank reset preserves it",async()=>{
  const p=practiceUser.cookie,o=practiceOther.cookie
  const req=(await qa("requirement.create",{title:"Candidate retry",specification:"One debit per key"},p)).body.data
  const tc=(await qa("case.create",{requirementId:req.id,title:"Repeated charge",steps:"Send twice",expected:"One debit",priority:"HIGH"},p)).body.data
  const run=(await qa("run.create",{title:"Candidate QA",environment:"LOCAL"},p)).body.data
  practiceResult=(await qa("result.record",{runId:run.id,caseId:tc.id,status:"FAILED",evidence:"Two candidate debits",requestId:practiceRequest},p)).body.data
  practiceBug=(await qa("bug.create",{resultId:practiceResult.id,title:"Duplicate candidate debit",steps:"Send same key twice",expected:"One debit",actual:"Two debits",severity:"HIGH"},p)).body.data
  assert.equal((await practice(o,"INC-101","submit",{resultId:practiceResult.id,bugId:practiceBug.id})).status,404)
  assert.equal((await practice(p,"INC-101","submit",{resultId:practiceResult.id})).status,400)
  assert.equal((await practice(p,"INC-102","submit",{resultId:practiceResult.id,bugId:practiceBug.id})).status,400)
  assert.equal((await practice(p,"INC-101","submit",{resultId:practiceResult.id,bugId:practiceBug.id})).status,200)
  assert.equal((await practice(p,"INC-101","sandbox.run",{amount:"10",idempotencyKey:"p3"})).status,409)
  assert.equal((await post("/api/reset",p,{confirmation:"RESET_BANK",idempotencyKey:"practice-bank-reset"})).status,200)
  const pState=(await practices(p)).progress.find(x=>x.task_key==="INC-101")
  assert.equal(pState.status,"SUBMITTED");assert.equal(pState.bug_id,practiceBug.id)
  assert.equal((await practices(p)).calls.filter(x=>x.task_key==="INC-101").length,5)
})

test("SQL-01: read-only teaching snapshot includes both transfer ledger entries but never other workspace or credentials",async()=>{
  const owner=await signup("snapshot-owner"),other=await signup("snapshot-other")
  const a=(await request("/api/accounts",{cookie:owner.cookie})).body.data
  const b=(await request("/api/accounts",{cookie:other.cookie})).body.data
  const moved=await post("/api/transfers",owner.cookie,{sourceAccountId:a.accounts[0].id,destinationAccountId:a.recipients[0].id,amount:"20.00",idempotencyKey:"sql-snapshot-transfer"})
  assert.equal(moved.status,201)
  assert.equal((await request("/api/sql-snapshot")).status,401)
  assert.equal((await post("/api/sql-snapshot",owner.cookie,{sql:"SELECT * FROM users"})).status,405)
  assert.equal((await request("/api/sql-snapshot?sql=SELECT%201",{cookie:owner.cookie})).status,400)
  const r=await request("/api/sql-snapshot",{cookie:owner.cookie});assert.equal(r.status,200)
  const snap=r.body.data;assert.equal(snap.rowLimit,100);assert.deepEqual(snap.truncated,[])
  assert.equal(snap.tables.accounts.length,2)
  assert.equal(snap.tables.accounts.find(x=>x.account_role==="OWN").balance,"99980.00000000")
  assert.equal(snap.tables.accounts.find(x=>x.account_role==="RECIPIENT").balance,"20.00000000")
  const ledger=snap.tables.transactions.filter(x=>x.reference===moved.body.data.id)
  assert.deepEqual(ledger.map(x=>x.direction).sort(),["CREDIT","DEBIT"])
  assert.equal(snap.tables.events[0].source_request_id,moved.headers.get("x-request-id"))
  assert.ok(snap.tables.audit_logs.some(x=>x.request_id===moved.headers.get("x-request-id")))
  for(const secret of [b.accounts[0].id,b.recipients[0].id,"password_hash","token_hash","idempotency_key_hash","snapshot-other@example.test"])assert.ok(!JSON.stringify(snap).includes(secret))
  const foreign=(await request("/api/sql-snapshot",{cookie:other.cookie})).body.data
  assert.equal(foreign.tables.transfers.length,0);assert.equal(foreign.tables.events.length,0)
})
test("SQL-02: per-table snapshot cap is disclosed rather than silently truncating",async()=>{
  const owner=await signup("snapshot-cap"),id=owner.body.data.id
  await pg.query("INSERT INTO audit_log(user_id,action,entity_type,metadata) SELECT $1,'EVENT_RETRY','event','{}'::jsonb FROM generate_series(1,101)",[id])
  const r=await request("/api/sql-snapshot",{cookie:owner.cookie});assert.equal(r.status,200)
  assert.equal(r.body.data.tables.audit_logs.length,100);assert.deepEqual(r.body.data.truncated,["audit_logs"])
})

let traceUser,traceOther,traceSource,traceConsumer,traceOperation
const trace=async(cookie,requestId)=>(await request("/api/trace?requestId="+requestId,{cookie})).body.data
test("TRACE-01: source and worker correlation, real ledger, notification and user-declared QA evidence",async()=>{
 traceUser=await signup("trace-owner");traceOther=await signup("trace-other")
 const p=traceUser.cookie,o=traceOther.cookie
 const a=(await request("/api/accounts",{cookie:p})).body.data
 const moved=await post("/api/transfers",p,{sourceAccountId:a.accounts[0].id,destinationAccountId:a.recipients[0].id,amount:"25.00",idempotencyKey:"trace-transfer"})
 assert.equal(moved.status,201);traceSource=moved.headers.get("x-request-id");traceOperation=moved.body.data.id
 const event=(await events(p)).events[0]
 const failure=await eventAction(p,event.id,"PROCESS","SIMULATE_FAILURE","trace-fail");assert.equal(failure.status,200)
 const success=await eventAction(p,event.id,"PROCESS","SUCCESS","trace-ok");traceConsumer=success.headers.get("x-request-id")
 const req=(await qa("requirement.create",{title:"Trace requirement",specification:"Correlate transfer"},p)).body.data
 const tc=(await qa("case.create",{requirementId:req.id,title:"Trace test",steps:"Check worker",expected:"Matching transfer",priority:"HIGH"},p)).body.data
 const run=(await qa("run.create",{title:"Trace run",environment:"LOCAL"},p)).body.data
 const res=(await qa("result.record",{runId:run.id,caseId:tc.id,status:"PASSED",evidence:"Observed transfer and notification",requestId:traceConsumer},p)).body.data
 const bySource=await trace(p,traceSource),byConsumer=await trace(p,traceConsumer)
 assert.equal(bySource.evidenceStatus,"FOUND");assert.equal(byConsumer.evidenceStatus,"FOUND")
 assert.equal(byConsumer.sourceRequestId,traceSource);assert.equal(bySource.operations[0].id,traceOperation)
 assert.deepEqual(byConsumer.ledger.map(x=>x.direction).sort(),["CREDIT","DEBIT"])
 assert.equal(bySource.attempts.length,2);assert.equal(bySource.notifications.length,1);assert.equal(bySource.events.length,1)
 assert.ok(bySource.audits.some(x=>x.action==="TRANSFER_COMPLETED"))
 assert.ok(bySource.audits.some(x=>x.action==="EVENT_PROCESSED"))
 assert.equal(bySource.qa[0].result_id,res.id);assert.equal(bySource.qa[0].case_title,"Trace test");assert.equal(byConsumer.qa[0].requirement_title,"Trace requirement")
 assert.deepEqual(bySource.operations,byConsumer.operations)
 const foreign=await trace(o,traceSource)
 assert.equal(foreign.evidenceStatus,"NOT_FOUND");assert.equal(foreign.ledger.length,0);assert.equal(foreign.qa.length,0)
 assert.equal((await request("/api/trace?requestId="+traceSource)).status,401)
 assert.equal((await request("/api/trace?requestId=invalid",{cookie:p})).status,400)
 assert.equal((await request("/api/trace?requestId="+traceSource+"&user=wrong",{cookie:p})).status,400)
})
test("TRACE-02: bank reset preserves historical audit and QA without reconstructing deleted operation rows",async()=>{
 const p=traceUser.cookie
 assert.equal((await post("/api/reset",p,{confirmation:"RESET_BANK",idempotencyKey:"trace-reset"})).status,200)
 const historical=await trace(p,traceConsumer)
 assert.equal(historical.sourceRequestId,traceSource);assert.equal(historical.evidenceStatus,"FOUND");assert.equal(historical.operationReferenceCount,1)
 assert.equal(historical.operations.length,0);assert.equal(historical.ledger.length,0);assert.equal(historical.events.length,0);assert.equal(historical.notifications.length,0)
 assert.ok(historical.audits.some(x=>x.action==="TRANSFER_COMPLETED"));assert.ok(historical.audits.some(x=>x.action==="EVENT_PROCESSED"));assert.equal(historical.qa.length,1)
})
test("TRACE-03: isolated candidate group and linked failed result distinguish real HTTP status from declared QA",async()=>{
 const p=practiceUser.cookie
 const t=await trace(p,practiceRequest);assert.equal(t.evidenceStatus,"FOUND");assert.equal(t.operations.length,0)
 assert.equal(t.practice.length,3);assert.ok(t.practice.every(x=>x.generation===1&&x.idempotency_key==="p1"))
 assert.ok(t.practice.some(x=>x.http_status===409));assert.equal(t.qa[0].bug_id,practiceBug.id)
 const o=traceOther.cookie
 const req=(await qa("requirement.create",{title:"Declared ID",specification:"Own user-entered result"},o)).body.data
 const tc=(await qa("case.create",{requirementId:req.id,title:"Unverified",steps:"Enter reference",expected:"No foreign data",priority:"LOW"},o)).body.data
 const run=(await qa("run.create",{title:"Declaration",environment:"LOCAL"},o)).body.data
 await qa("result.record",{runId:run.id,caseId:tc.id,status:"FAILED",evidence:"Declared only",requestId:traceSource},o)
 const declared=await trace(o,traceSource)
 assert.equal(declared.evidenceStatus,"DECLARED_ONLY");assert.equal(declared.qa.length,1);assert.equal(declared.audits.length,0);assert.equal(declared.ledger.length,0);assert.equal(declared.events.length,0)
})

test("CHECKS-01: real scoped ledger, FX, payment and event checks, empty categories skip",async()=>{
 const u=await signup("consistency-owner"),other=await signup("consistency-other"),p=u.cookie
 const get=async cookie=>(await request("/api/qa-checks",{cookie})).body.data
 const empty=await get(p)
 assert.equal(empty.status,"PASSED_WITH_SKIPS")
 assert.equal(empty.checks.find(c=>c.id==="ACCOUNT-LEDGER").observed,2)
 assert.equal(empty.checks.filter(c=>c.status==="SKIPPED").length,4)
 const a=(await request("/api/accounts",{cookie:p})).body.data
 const t=await post("/api/transfers",p,{sourceAccountId:a.accounts[0].id,destinationAccountId:a.recipients[0].id,amount:"25.00",idempotencyKey:"checks-t"})
 assert.equal(t.status,201)
 const card=await post("/api/cards",p,{action:"create",accountId:a.accounts[0].id,limit:"100.00"})
 assert.equal(card.status,201)
 assert.equal((await post("/api/payments",p,{cardId:card.body.data.id,merchant:"Checks",amount:"15.00",idempotencyKey:"checks-p"})).status,201)
 assert.equal((await post("/api/exchange",p,{sourceAccountId:a.accounts[0].id,amount:"50.00",idempotencyKey:"checks-fx"})).status,201)
 const e=(await events(p)).events.find(x=>x.operation_id===t.body.data.id)
 assert.equal((await eventAction(p,e.id,"PROCESS","SUCCESS","checks-worker")).status,200)
 const before=(await request("/api/accounts",{cookie:p})).body.data
 const result=await get(p)
 assert.equal(result.status,"PASSED",JSON.stringify(result))
 assert.ok(result.checks.every(c=>c.status==="PASSED"&&c.observed>0&&c.issueCount===0))
 assert.deepEqual((await request("/api/accounts",{cookie:p})).body.data,before)
 // Deliberate corruption in the disposable database, never in hosted QA.
 await pg.query("UPDATE accounts SET balance=balance+1 WHERE id=$1",[a.accounts[0].id])
 const fail=await get(p)
 assert.equal(fail.status,"FAILED")
 assert.deepEqual(fail.checks.find(c=>c.id==="ACCOUNT-LEDGER").issueIds,[a.accounts[0].id])
 assert.equal((await get(other.cookie)).status,"PASSED_WITH_SKIPS")
 assert.ok(!JSON.stringify(await get(other.cookie)).includes(a.accounts[0].id))
 await pg.query("UPDATE accounts SET balance=balance-1 WHERE id=$1",[a.accounts[0].id])
 assert.equal((await get(p)).status,"PASSED")
 assert.equal((await request("/api/qa-checks")).status,401)
 assert.equal((await request("/api/qa-checks?userId=x",{cookie:p})).status,400)
 assert.equal((await post("/api/qa-checks",p,{})).status,405)
})

test("QA-KAFKA: imported Kafka results stay supplied evidence, scoped and idempotent",async()=>{
  const report={runId:"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee",suite:"kafka",environment:"local-disposable-pglite",checks:[{name:"KAFKA fixture: offset",status:"passed"}]}
  const res=await qa("report.import",{report})
  assert.equal(res.status,200);assert.equal(res.body.data.source,"IMPORTED")
  assert.equal((await qa("report.import",{report})).body.data.replayed,true)
  assert.equal((await workspace()).results.filter(r=>r.run_id===res.body.data.id).length,1)
  assert.ok(!(await workspace(otherQa.cookie)).runs.some(r=>r.id===res.body.data.id))
})


test("QA-LOGS: API accepts scoped imported logs suite and OpenAPI describes both local integrations",async()=>{
  const schema=JSON.parse(await readFile(new URL("../public/openapi.json",import.meta.url),"utf8")).components.schemas.QaAction
  const action=schema.oneOf.find(x=>x.properties.action.const==="report.import")
  assert.ok(action.properties.report.properties.suite.enum.includes("kafka"))
  assert.ok(action.properties.report.properties.suite.enum.includes("logs"))
  const report={runId:"dddddddd-dddd-dddd-dddd-dddddddddddd",suite:"logs",environment:"local-disposable-pglite",checks:[{name:"LOG fixture: indexed evidence",status:"passed"}]}
  const res=await qa("report.import",{report})
  assert.equal(res.status,200);assert.equal(res.body.data.source,"IMPORTED")
  assert.equal((await qa("report.import",{report})).body.data.replayed,true)
  assert.ok(!(await workspace(otherQa.cookie)).runs.some(r=>r.id===res.body.data.id))
})

// Separate disposable learner: actual persisted records, no writes from report generation.
let readyUser, readyRelease, readyReq, readyCase, readyDraft, readyMissing, readyOther, readyOtherCase, readyBug
const readyWrite=async(action,args)=>{
 const r=await post("/api/qa",readyUser.cookie,{action,...args});assert.equal(r.status,200,JSON.stringify(r.body));return r.body.data
}
async function readyReport({releaseId=readyRelease.id,environment="QA",requirements=[readyReq.id],cookie=readyUser.cookie}={}){
 const query=new URLSearchParams({report:"release-readiness",releaseId,environment});for(const id of requirements)query.append("requirementId",id)
 return request("/api/qa?"+query,{cookie})
}
const readyResult=async(caseId,status,environment="QA",releaseId=readyRelease.id)=>{
 const run=await readyWrite("run.create",{title:"Run "+status,environment,releaseId});return readyWrite("result.record",{runId:run.id,caseId,status,evidence:"Observed actual training outcome "+status})
}
test("READY-01: explicit requirements, missing cases and unexecuted tests block; foreign and invalid scopes denied",async()=>{
 readyUser=await signup("readiness-user");assert.equal(readyUser.status,201)
 readyRelease=await readyWrite("release.create",{title:"Release candidate"})
 readyReq=await readyWrite("requirement.create",{title:"Payment replay",specification:"No duplicate debit"})
 await readyWrite("requirement.status",{id:readyReq.id,status:"READY"})
 readyCase=await readyWrite("case.create",{requirementId:readyReq.id,title:"Replay",steps:"Replay",expected:"Single debit",priority:"HIGH",automationRef:"readiness-auto"})
 readyDraft=await readyWrite("requirement.create",{title:"Draft",specification:"Await clarification"})
 readyMissing=await readyWrite("requirement.create",{title:"Missing case",specification:"Needs coverage"});await readyWrite("requirement.status",{id:readyMissing.id,status:"READY"})
 const r=await readyReport({requirements:[readyReq.id,readyDraft.id,readyMissing.id]});assert.equal(r.status,200)
 assert.deepEqual(r.body.data.summary.counts,{PASSED:0,FAILED:0,BLOCKED:0,SKIPPED:0,NOT_RUN:1})
 assert.equal(r.body.data.decision,"BLOCKED");assert.equal(r.body.data.summary.covered,1)
 for(const code of ["DRAFT_REQUIREMENT","MISSING_CASES","INCOMPLETE_OR_FAILED"])assert.ok(r.body.data.blockers.includes(code))
 assert.equal((await readyReport({requirements:[]})).status,400)
 assert.equal((await readyReport({requirements:[readyReq.id,readyReq.id]})).status,400)
 assert.equal((await readyReport({environment:"PROD"})).status,400)
 assert.equal((await readyReport({cookie:bob.cookie})).status,404)
 assert.equal((await readyReport({requirements:[requirement.id]})).status,404)
 assert.equal((await readyReport({releaseId:release.id})).status,404)
 assert.equal((await request("/api/qa?report=other",{cookie:readyUser.cookie})).status,400)
})
test("READY-02: exact release and environment; outside-scope results excluded; latest failure counts once",async()=>{
 readyOther=await readyWrite("requirement.create",{title:"Out of scope",specification:"Unrelated"});await readyWrite("requirement.status",{id:readyOther.id,status:"READY"})
 readyOtherCase=await readyWrite("case.create",{requirementId:readyOther.id,title:"Other",steps:"Check",expected:"Pass",priority:"LOW"})
 await readyResult(readyCase.id,"PASSED","LOCAL")
 const otherRelease=await readyWrite("release.create",{title:"Different version"});await readyResult(readyCase.id,"PASSED","QA",otherRelease.id)
 await readyResult(readyOtherCase.id,"FAILED")
 assert.equal((await readyReport()).body.data.summary.counts.NOT_RUN,1)
 await readyResult(readyCase.id,"PASSED")
 const failed=await readyResult(readyCase.id,"FAILED")
 const r=(await readyReport()).body.data;assert.equal(r.summary.counts.FAILED,1);assert.equal(r.summary.counts.PASSED,0);assert.equal(r.summary.excludedResults,1);assert.equal(r.matrix[0].cases[0].latest.id,failed.id)
 readyBug=await readyWrite("bug.create",{resultId:failed.id,title:"Replay defect",steps:"Retry",expected:"Single debit",actual:"Two debits",severity:"HIGH"})
})
test("READY-03: passing retest cannot hide open blocker; verified defect and scoped manual pass yield only human review",async()=>{
 await readyWrite("bug.status",{id:readyBug.id,status:"IN_PROGRESS"});await readyWrite("bug.status",{id:readyBug.id,status:"FIXED"})
 const passed=await readyResult(readyCase.id,"PASSED")
 let r=(await readyReport()).body.data;assert.equal(r.summary.counts.PASSED,1);assert.equal(r.summary.blockingDefects,1);assert.equal(r.decision,"BLOCKED");assert.ok(r.blockers.includes("BLOCKING_DEFECT"))
 await readyWrite("bug.status",{id:readyBug.id,status:"VERIFIED",retestResultId:passed.id})
 r=(await readyReport()).body.data;assert.equal(r.decision,"READY_FOR_REVIEW");assert.equal(r.summary.blockingDefects,0);assert.equal(r.matrix[0].cases[0].latest.source,"MANUAL")
})
test("READY-04: imported pass requires review; unlinked nonpass blocks; report does not mutate workspace",async()=>{
 const {randomUUID}=await import("node:crypto")
 await readyWrite("report.import",{releaseId:readyRelease.id,report:{runId:randomUUID(),suite:"regression",environment:"local-disposable-pglite",checks:[{name:"readiness-auto",status:"passed"}]}})
 let r=(await readyReport({environment:"LOCAL"})).body.data;assert.equal(r.decision,"REVIEW_REQUIRED");assert.ok(r.review.includes("IMPORTED_PASS"));assert.equal(r.matrix[0].cases[0].latest.source,"IMPORTED")
 await readyWrite("report.import",{releaseId:readyRelease.id,report:{runId:randomUUID(),suite:"regression",environment:"local-disposable-pglite",checks:[{name:"unknown failed check",status:"failed",error:"Actual failure"}]}})
 const before=(await request("/api/qa",{cookie:readyUser.cookie})).body.data
 r=(await readyReport({environment:"LOCAL"})).body.data;assert.equal(r.decision,"BLOCKED");assert.ok(r.blockers.includes("UNLINKED_NONPASS"));assert.equal(r.unmappedNonpass[0].title,"unknown failed check")
 assert.equal((await readyReport()).body.data.decision,"READY_FOR_REVIEW")
 assert.deepEqual((await request("/api/qa",{cookie:readyUser.cookie})).body.data,before)
})
test("READY-05: skipped/blocked outcomes never pass; lower severity remains a review item",async()=>{
 await readyResult(readyOtherCase.id,"SKIPPED")
 let r=(await readyReport({requirements:[readyOther.id]})).body.data;assert.equal(r.summary.counts.SKIPPED,1);assert.equal(r.decision,"BLOCKED")
 await readyResult(readyOtherCase.id,"BLOCKED")
 r=(await readyReport({requirements:[readyOther.id]})).body.data;assert.equal(r.summary.counts.BLOCKED,1);assert.equal(r.decision,"BLOCKED")
 const failed=await readyResult(readyOtherCase.id,"FAILED")
 await readyWrite("bug.create",{resultId:failed.id,title:"Lower priority issue",steps:"Observe",expected:"A",actual:"B",severity:"LOW"})
 await readyResult(readyOtherCase.id,"PASSED")
 r=(await readyReport({requirements:[readyOther.id]})).body.data;assert.equal(r.summary.counts.PASSED,1);assert.equal(r.summary.blockingDefects,0);assert.equal(r.decision,"REVIEW_REQUIRED");assert.ok(r.review.includes("OTHER_OPEN_DEFECT"))
})

test("READY-06: compare owned releases in one environment; exact cases and latest outcomes, no writes",async()=>{
 const baseline=await readyWrite("release.create",{title:"Comparison baseline"})
 const target=await readyWrite("release.create",{title:"Comparison target"})
 const req=await readyWrite("requirement.create",{title:"Comparison requirement",specification:"Exercise result changes"})
 await readyWrite("requirement.status",{id:req.id,status:"READY"})
 const pairs=[
  ["PASSED","FAILED","REGRESSION"],["PASSED",null,"COVERAGE_GAP"],
  ["PASSED","BLOCKED","COVERAGE_GAP"],["PASSED","SKIPPED","COVERAGE_GAP"],
  ["FAILED","PASSED","NEW_PASS"],[null,null,"UNCHANGED"],
  ["PASSED","PASSED","UNCHANGED"],["FAILED","BLOCKED","OTHER_CHANGE"]
 ]
 const cases=[]
 for(const [index,[prior,current]] of pairs.entries()){
  const c=await readyWrite("case.create",{requirementId:req.id,title:"Comparison case "+index,steps:"Observe",expected:"Pass",priority:"MEDIUM"})
  cases.push(c)
  if(prior)await readyResult(c.id,prior,"QA",baseline.id)
  if(current)await readyResult(c.id,current,"QA",target.id)
 }
 await readyResult(cases[1].id,"PASSED","LOCAL",target.id)
 await readyResult(readyOtherCase.id,"FAILED","QA",target.id)
 const query=new URLSearchParams({report:"release-readiness",releaseId:target.id,environment:"QA",requirementId:req.id,baselineReleaseId:baseline.id})
 const before=(await request("/api/qa",{cookie:readyUser.cookie})).body.data
 const response=await request("/api/qa?"+query,{cookie:readyUser.cookie})
 assert.equal(response.status,200)
 const report=response.body.data
 assert.equal(report.releaseId,target.id)
 assert.equal(report.comparison.baseline.releaseId,baseline.id)
 assert.deepEqual(report.comparison.counts,{REGRESSION:1,COVERAGE_GAP:3,NEW_PASS:1,UNCHANGED:2,OTHER_CHANGE:1})
 assert.equal(report.comparison.targetNonpass,6);assert.equal(report.summary.excludedResults,1)
 assert.equal(report.comparison.rows.length,pairs.length)
 for(const [index,[prior,current,change]] of pairs.entries()){
  const row=report.comparison.rows.find(r=>r.caseId===cases[index].id)
  assert.equal(row.change,change)
  assert.equal(row.baseline.outcome,prior??"NOT_RUN");assert.equal(row.target.outcome,current??"NOT_RUN")
  assert.equal(Boolean(row.baseline.latest),Boolean(prior));assert.equal(Boolean(row.target.latest),Boolean(current))
 }
 assert.equal((await request("/api/qa?"+query,{cookie:bob.cookie})).status,404)
 query.set("baselineReleaseId",release.id)
 assert.equal((await request("/api/qa?"+query,{cookie:readyUser.cookie})).status,404)
 query.set("baselineReleaseId",target.id)
 assert.equal((await request("/api/qa?"+query,{cookie:readyUser.cookie})).status,400)
 query.set("baselineReleaseId","bad")
 assert.equal((await request("/api/qa?"+query,{cookie:readyUser.cookie})).status,400)
 query.delete("baselineReleaseId")
 assert.ok(!Object.hasOwn((await request("/api/qa?"+query,{cookie:readyUser.cookie})).body.data,"comparison"))
 assert.deepEqual((await request("/api/qa",{cookie:readyUser.cookie})).body.data,before)
})

test("CONTRACT-HTTP: validate actual HTTP auth, balances, transfer, ledger, log and error response",async()=>{
 const {validateApiContract}=await import("../shared/api-contract.ts")
 const spec=JSON.parse(await readFile(new URL("../public/openapi.json",import.meta.url),"utf8"))
 const learner=await signup("contract-http-user")
 assert.equal(learner.status,201)
 function check(method,path,r){
  const report=validateApiContract(spec,{method,path,status:r.status,contentType:r.headers.get("content-type"),requestId:r.headers.get("x-request-id"),bodyText:JSON.stringify(r.body)})
  assert.equal(report.outcome,"PASSED",JSON.stringify(report));assert.equal(report.schemaChecked,true)
 }
 check("POST","/api/auth",learner)
 const session=await request("/api/auth",{cookie:learner.cookie});check("GET","/api/auth",session)
 const a=await request("/api/accounts",{cookie:learner.cookie});check("GET","/api/accounts",a)
 const input={sourceAccountId:a.body.data.accounts[0].id,destinationAccountId:a.body.data.recipients[0].id,amount:"12.34",idempotencyKey:"contract-transfer"}
 const first=await post("/api/transfers",learner.cookie,input);assert.equal(first.status,201);check("POST","/api/transfers",first)
 const replay=await post("/api/transfers",learner.cookie,input);assert.equal(replay.status,200);check("POST","/api/transfers",replay)
 const negative=await post("/api/transfers",learner.cookie,{...input,amount:"0"});assert.equal(negative.status,400);check("POST","/api/transfers",negative)
 for(const path of ["/api/transactions","/api/logs","/api/cards","/api/payments","/api/exchange","/api/qa"]){
  const res=await request(path,{cookie:learner.cookie});assert.equal(res.status,200);check("GET",path,res)
 }
 const unauthorized=await request("/api/accounts");assert.equal(unauthorized.status,401);check("GET","/api/accounts",unauthorized)
})

test("QA-PERFORMANCE: import supplied local measurements, reject changed replay and foreign workspace",async()=>{
 const suite=JSON.parse(await readFile(new URL("../public/openapi.json",import.meta.url),"utf8")).components.schemas.QaAction.oneOf.find(x=>x.properties.action.const==="report.import").properties.report.properties
 assert.ok(suite.suite.enum.includes("performance"))
 assert.equal(suite.checks.items.properties.evidence.type,"string")
 const {randomUUID}=await import("node:crypto")
 const supplied={runId:randomUUID(),suite:"performance",environment:"local-disposable-pglite",checks:[{name:"PERF fixture control: p95",status:"passed",evidence:JSON.stringify({p95Ms:42})}]}
 const result=await qa("report.import",{report:supplied});assert.equal(result.status,200);assert.equal(result.body.data.source,"IMPORTED")
 const found=(await workspace()).results.find(r=>r.run_id===result.body.data.id)
 assert.equal(JSON.parse(found.evidence).p95Ms,42)
 assert.equal((await qa("report.import",{report:supplied})).body.data.replayed,true)
 assert.equal((await qa("report.import",{report:{...supplied,checks:[{...supplied.checks[0],evidence:"changed"}]}})).status,409)
 assert.ok(!(await workspace(otherQa.cookie)).runs.some(r=>r.id===result.body.data.id))
 assert.equal((await qa("report.import",{report:{...supplied,runId:randomUUID(),environment:"QA"}})).status,400)
})
