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
const migrationNames = ["0001_create_schema_migrations", "0002_create_fintech_schema", "0003_create_lab_sessions"]
before(async () => {
  pg = new PGlite({ extensions: { pgcrypto } })
  await pg.waitReady
  for (const name of migrationNames) await pg.exec(await readFile(new URL("../database/migrations/"+name+".sql", import.meta.url),"utf8"))
  const db = {query:(sql,params)=>pg.query(sql,params),transaction:(fn)=>pg.transaction(tx=>fn(tx))}
  for (const name of ["auth","accounts","transactions","transfers","logs"]) endpoints.set("/api/"+name,makeHandler(name,db,false))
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
test("the three migrations create actual domain and session tables",async()=>{
  const {rows}=await pg.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")
  assert.equal(rows.length,12)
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
  assert.equal(aliceAccount.balance,"1000.00000000")
  assert.ok(!JSON.stringify(a.body).includes(bobAccount.id))
})
test("an invalid origin and foreign account are rejected without changing balances",async()=>{
  assert.equal((await request("/api/transfers",{method:"POST",cookie:alice.cookie,headers:{Origin:"https://unrelated.example"},body:{}})).status,403)
  assert.equal((await transfer(alice.cookie,{sourceAccountId:bobAccount.id})).status,404)
  assert.equal((await transfer(alice.cookie,{destinationAccountId:bobAccount.id})).status,404)
  assert.equal((await request("/api/accounts",{cookie:alice.cookie})).body.data.accounts[0].balance,"1000.00000000")
})
test("a completed transfer persists two ledger rows, exact debit/credit, and audit request ID",async()=>{
  const r=await transfer(alice.cookie);assert.equal(r.status,201)
  assert.equal(r.body.data.amount,"125.05000000")
  assert.equal(r.body.meta.requestId,r.headers.get("x-request-id"))
  const accounts=(await request("/api/accounts",{cookie:alice.cookie})).body.data.accounts
  assert.equal(accounts[0].balance,"874.95000000")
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
  assert.equal((await request("/api/accounts",{cookie:alice.cookie})).body.data.accounts[0].balance,"874.95000000")
  assert.equal((await pg.query("SELECT count(*)::int AS n FROM transfers")).rows[0].n,1)
})
test("boundary, malformed, and insufficient funds requests do not persist transfers",async()=>{
  for(const amount of ["0","-5","0.001","1e3","NaN","10000000000"]){
    assert.equal((await transfer(alice.cookie,{amount,idempotencyKey:"bad-"+amount})).status,400,amount)
  }
  assert.equal((await transfer(alice.cookie,{amount:"874.96",idempotencyKey:"exceeds"})).status,409)
  assert.equal((await pg.query("SELECT count(*)::int AS n FROM transfers")).rows[0].n,1)
})
test("forced audit write failure rolls back debit, credit, transfer and ledger together",async()=>{
  await pg.exec("CREATE FUNCTION training_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test rollback'; END $$; CREATE TRIGGER training_fail_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION training_fail_audit()")
  try {
    const r=await transfer(alice.cookie,{amount:"10.00",idempotencyKey:"forced-rollback"})
    assert.equal(r.status,503)
    const {rows}=await pg.query("SELECT balance::text FROM accounts WHERE id=$1",[aliceAccount.id])
    assert.equal(rows[0].balance,"874.95000000")
    assert.equal((await pg.query("SELECT count(*)::int AS n FROM transfers")).rows[0].n,1)
  }finally{await pg.exec("DROP TRIGGER training_fail_audit ON audit_log; DROP FUNCTION training_fail_audit()")}
})
test("session logout revokes server authorization",async()=>{
  assert.equal((await request("/api/auth",{method:"DELETE",cookie:alice.cookie})).status,200)
  assert.equal((await request("/api/accounts",{cookie:alice.cookie})).status,401)
  assert.equal((await request("/api/accounts",{cookie:bob.cookie})).status,200)
})
