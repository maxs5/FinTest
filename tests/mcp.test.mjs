import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { fileURLToPath } from "node:url"
const root=fileURLToPath(new URL("../",import.meta.url))
let lab,client,base
const email="mcp-learner@example.test",password="SyntheticPassword123"
before(async()=>{
  lab=spawn(process.execPath,["--experimental-transform-types","scripts/serve-lab.mjs"],{cwd:root,env:{...process.env,LAB_PORT:"0"},stdio:["ignore","pipe","pipe"]})
  lab.stderr.on("data",()=>{})
  const port=await new Promise((resolve,reject)=>{
    let buffer=""
    const timer=setTimeout(()=>reject(new Error("Local server did not start")),30000)
    lab.stdout.on("data",d=>{buffer+=String(d);const found=buffer.match(/127\.0\.0\.1:(\d+)/);if(found){clearTimeout(timer);resolve(found[1])}})
    lab.once("exit",code=>{clearTimeout(timer);reject(new Error("Local lab exited "+code))})
  })
  base="http://127.0.0.1:"+port
  client=new Client({name:"fintest-integration",version:"1.0.0"})
  await client.connect(new StdioClientTransport({command:process.execPath,args:["scripts/qa-mcp.mjs"],cwd:root,env:{PATH:process.env.PATH??"",HOME:process.env.HOME??"",FINTEST_QA_PORT:port},stderr:"pipe"}))
})
after(async()=>{
  if(client)await client.close()
  if(lab&&!lab.killed)lab.kill("SIGTERM")
})
async function call(name,args={}){
  const r=await client.callTool({name,arguments:args})
  assert.equal(r.isError??false,false,JSON.stringify(r.content))
  return r.structuredContent
}
test("MCP-01: real initialize, tool discovery, auth and scoped API",async()=>{
  const listed=await client.listTools()
  assert.ok(listed.tools.some(t=>t.name==="qa_run_automated"))
  assert.ok(listed.tools.some(t=>t.name==="qa_create_case"&&t.inputSchema.properties.requirementId))
  assert.equal((await client.callTool({name:"qa_workspace",arguments:{}})).isError,true)
  const cap=await call("qa_capabilities")
  assert.equal(cap.environment,"local-disposable")
  const contract=await call("qa_read_contract");assert.ok(contract.openapi.paths["/api/qa"])
  const u=await call("qa_sign_in",{action:"register",email,password,name:"MCP Learner"})
  assert.equal(u.user.email,email)
  assert.ok(!JSON.stringify(u).includes("fintest_session"))
  const req=await call("qa_create_requirement",{title:"Payment replay",specification:"No second debit"})
  const c=await call("qa_create_case",{requirementId:req.data.id,title:"Replay",steps:"Send duplicate key",expected:"Single debit",priority:"HIGH",automationRef:"PAY-02: replay, conflict, foreign card and decimal boundaries"})
  const w=await call("qa_workspace")
  assert.equal(w.data.cases[0].id,c.data.id)
  // Prove tool writes are visible through the exact same HTTP endpoint as the UI.
  const auth=await fetch(base+"/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"login",email,password})})
  assert.equal(auth.status,200)
  const http=await fetch(base+"/api/qa",{headers:{Cookie:auth.headers.get("set-cookie").split(";")[0]}})
  const snapshot=await http.json();assert.equal(snapshot.data.cases[0].id,c.data.id)
})
test("MCP-02: execute actual regression and persist imported evidence linked to case",async()=>{
  const r=await call("qa_run_automated",{suite:"regression"})
  assert.equal(r.report.status,"passed")
  assert.ok(r.report.summary.total>=26)
  assert.equal(r.report.summary.total,r.report.summary.passed)
  const w=(await call("qa_workspace")).data
  const results=w.results.filter(x=>x.run_id===r.run.id)
  assert.equal(results.length,r.report.summary.total)
  assert.equal(w.runs[0].source,"IMPORTED")
  assert.equal(results.find(x=>x.title==="PAY-02: replay, conflict, foreign card and decimal boundaries").case_id,w.cases[0].id)
  await call("qa_sign_in",{action:"register",email:"mcp-other@example.test",password,name:"Other"})
  assert.equal((await call("qa_workspace")).data.runs.length,0)
})
test("MCP-03: agent reads actual scoped trace and cannot read another learner's operation",async()=>{
 await call("qa_sign_in",{action:"login",email,password})
 const login=await fetch(base+"/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"login",email,password})})
 const session=login.headers.get("set-cookie").split(";")[0]
 const a=(await (await fetch(base+"/api/accounts",{headers:{Cookie:session}})).json()).data
 const moved=await fetch(base+"/api/transfers",{method:"POST",headers:{Cookie:session,"Content-Type":"application/json"},body:JSON.stringify({sourceAccountId:a.accounts[0].id,destinationAccountId:a.recipients[0].id,amount:"10.00",idempotencyKey:"mcp-trace"})})
 assert.equal(moved.status,201)
 const id=moved.headers.get("x-request-id"),result=(await call("qa_read_trace",{requestId:id})).data
 assert.equal(result.evidenceStatus,"FOUND");assert.equal(result.ledger.length,2)
 await call("qa_sign_in",{action:"login",email:"mcp-other@example.test",password})
 const foreign=(await call("qa_read_trace",{requestId:id})).data
 assert.equal(foreign.evidenceStatus,"NOT_FOUND");assert.equal(foreign.ledger.length,0)
})
