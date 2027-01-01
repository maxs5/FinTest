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
  assert.ok(r.report.checks.some(c=>c.name.startsWith("CONTRACT-HTTP:")&&c.status==="passed"))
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

test("MCP-04: practice agent executes actual candidate requests and submits traceable defect",async()=>{
 await call("qa_sign_in",{action:"register",email:"mcp-practice@example.test",password,name:"Practice agent"})
 const list=(await call("qa_list_practice")).data
 assert.ok(list.tasks.some(t=>t.key==="INC-101"))
 assert.equal((await call("qa_run_consistency")).data.status,"PASSED_WITH_SKIPS")
 await call("qa_start_ticket",{taskKey:"INC-101"})
 const input={taskKey:"INC-101",amount:"10.00",idempotencyKey:"candidate-agent"}
 const first=await call("qa_candidate_request",input)
 const second=await call("qa_candidate_request",input)
 assert.equal(first.httpStatus,201);assert.equal(second.httpStatus,200)
 assert.notDeepEqual(first.data,second.data)
 const conflict=await call("qa_candidate_request",{...input,amount:"11.00"})
 assert.equal(conflict.httpStatus,409)
 const evidence=(await call("qa_read_trace",{requestId:second.meta.requestId})).data
 assert.equal(evidence.practice.length,3)
 const req=(await call("qa_create_requirement",{title:"Candidate retry",specification:"Identical retry must not debit"})).data
 const tc=(await call("qa_create_case",{requirementId:req.id,title:"Retry payment",steps:"Send same amount and key twice",expected:"Second request does not debit",priority:"HIGH"})).data
 const run=(await call("qa_create_run",{title:"Candidate run",environment:"LOCAL"})).data
 const result=(await call("qa_record_result",{runId:run.id,caseId:tc.id,status:"FAILED",evidence:JSON.stringify({first:first.data,second:second.data}),requestId:second.meta.requestId})).data
 const bug=(await call("qa_create_bug",{resultId:result.id,title:"Retry debits again",steps:"Send identical request twice",expected:"No additional debit",actual:"Candidate balance changed on retry",severity:"HIGH"})).data
 const submitted=await call("qa_submit_ticket",{taskKey:"INC-101",resultId:result.id,bugId:bug.id})
 assert.equal(submitted.data.status,"SUBMITTED")
 const progress=(await call("qa_list_practice")).data.progress.find(x=>x.task_key==="INC-101")
 assert.equal(progress.bug_id,bug.id)
})

test("MCP-05: local agent reads scoped release readiness through the same REST API",async()=>{
 await call("qa_sign_in",{action:"register",email:"mcp-readiness@example.test",password,name:"Readiness learner"})
 const release=(await call("qa_create_release",{title:"Local readiness"})).data
 const requirement=(await call("qa_create_requirement",{title:"Local requirement",specification:"Check"})).data
 await call("qa_set_requirement_status",{id:requirement.id,status:"READY"})
 await call("qa_create_case",{requirementId:requirement.id,title:"Local case",steps:"Check",expected:"Pass",priority:"HIGH"})
 const r=(await call("qa_release_readiness",{releaseId:release.id,environment:"LOCAL",requirementIds:[requirement.id]})).data
 assert.equal(r.decision,"BLOCKED");assert.equal(r.summary.counts.NOT_RUN,1)
 const baseline=(await call("qa_create_release",{title:"Local baseline"})).data
 const comparison=(await call("qa_release_readiness",{releaseId:release.id,environment:"LOCAL",requirementIds:[requirement.id],baselineReleaseId:baseline.id})).data.comparison
 assert.equal(comparison.baseline.releaseId,baseline.id);assert.equal(comparison.counts.UNCHANGED,1);assert.equal(comparison.targetNonpass,1)
 const listed=(await client.listTools()).tools.find(t=>t.name==="qa_release_readiness")
 assert.equal(listed.annotations.readOnlyHint,true)
})

test("MCP-06: local agent executes custom plan through actual HTTP and imports stored evidence",async()=>{
 await call("qa_sign_in",{action:"register",email:"mcp-custom@example.test",password,name:"Custom learner"})
 const design=(await call("qa_design_generate",{spec:{technique:"decision",conditions:["A","B"]}})).data
 assert.equal(design.rows.length,4)
 assert.ok(design.rows.every(row=>!Object.hasOwn(row,"expected")))
 const contract=(await call("qa_candidate_requirements")).data
 assert.ok(contract.revisions.includes("candidate-v2"))
 const req=(await call("qa_create_requirement",{title:"Transfer contract",specification:"Execute authored plan"})).data
 const tc=(await call("qa_create_case",{requirementId:req.id,title:"API scenario",steps:"Run plan",expected:"Follow contract",priority:"HIGH"})).data
 const plan={schemaVersion:1,name:"Local MCP plan",revision:"candidate-v2",steps:[{input:{operation:"transfer",amount:"12.34",idempotencyKey:"ok"},assertions:[{path:"status",operator:"eq",expected:201}]},{input:{operation:"transfer",amount:"-1",idempotencyKey:"bad"},assertions:[{path:"status",operator:"eq",expected:400}]}]}
 const started=(await call("qa_automation_start",{plan})).data
 const a=await call("qa_automation_step",{runId:started.id,index:0})
 assert.equal(a.httpStatus,201);assert.equal(a.data.step.transport,"HTTP")
 const b=await call("qa_automation_step",{runId:started.id,index:1})
 assert.equal(b.httpStatus,400);assert.equal(b.data.summary.status,"PASSED")
 const report=(await call("qa_automation_read",{runId:started.id})).data
 assert.equal(report.steps.length,2)
 assert.equal((await call("qa_read_trace",{requestId:b.data.step.requestId})).data.evidenceStatus,"FOUND")
 const imported=(await call("qa_automation_import",{runId:started.id,caseId:tc.id})).data
 assert.equal(imported.resultStatus,"PASSED")
 const workspace=(await call("qa_workspace")).data
 assert.equal(workspace.results.find(r=>r.id===imported.resultId).request_id,started.id)
 const suite=(await call("qa_suite_create",{name:"Local regression",sourceRunIds:[started.id]})).data
 const batch=(await call("qa_suite_start",{suiteId:suite.id,revision:"candidate-v2",executionKey:started.id})).data
 assert.equal(batch.summary.pending,1)
 assert.ok((await call("qa_suite_list")).data.suites.some(s=>s.id===suite.id))
 for (const index of [0,1]) await call("qa_automation_step",{runId:batch.runIds[0],index})
 const done=(await call("qa_suite_read",{batchId:batch.id})).data
 assert.equal(done.summary.status,"PASSED")
 assert.ok(done.runs[0].steps.every(s=>s.transport==="HTTP"))
 await call("qa_sign_in",{action:"login",email:"mcp-other@example.test",password})
 assert.equal((await client.callTool({name:"qa_automation_read",arguments:{runId:started.id}})).isError,true)
})

test("SEC-MCP: agent executes real isolated security checks and imports scoped evidence",async()=>{
 await call("qa_sign_in",{action:"register",email:"security-mcp@example.test",name:"Security learner",password})
 const auth=await fetch(base+"/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"login",email:"security-mcp@example.test",password})})
 const cookie=auth.headers.get("set-cookie").split(";")[0]
 const accounts=async()=> (await (await fetch(base+"/api/accounts",{headers:{Cookie:cookie}})).json()).data
 const before=await accounts()
 const req=(await call("qa_create_requirement",{title:"Access boundaries",specification:"Only authenticated learner may access own bank"})).data
 const tc=(await call("qa_create_case",{requirementId:req.id,title:"Authentication",steps:"Run disposable security suite",expected:"Anonymous access denied, own access allowed",priority:"HIGH",automationRef:"SEC-01: anonymous access denied, own access allowed"})).data
 const result=await call("qa_run_automated",{suite:"security"})
 assert.equal(result.report.status,"passed")
 assert.equal(result.report.summary.total,8)
 assert.equal(result.report.summary.passed,8)
 const ws=(await call("qa_workspace")).data
 const run=ws.runs.find(r=>r.id===result.run.id)
 assert.equal(run.source,"IMPORTED")
 const results=ws.results.filter(x=>x.run_id===run.id)
 assert.equal(results.length,8)
 const linked=results.find(x=>x.case_id===tc.id)
 const observed=JSON.parse(linked.evidence).requests
 assert.deepEqual(observed.map(r=>r.actual),[401,200])
 assert.ok(observed.every(r=>r.requestId && Object.keys(r).sort().join(",")==="actual,expected,method,path,requestId"))
 assert.deepEqual(await accounts(),before)
 await call("qa_sign_in",{action:"register",email:"security-other@example.test",name:"Other learner",password})
 assert.equal((await call("qa_workspace")).data.runs.length,0)
})
