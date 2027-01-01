import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { openDisposableBank } from "../scripts/disposable-bank.mjs"

test("CORR-MCP: actual HTTP/Kafka/Kibana same Request ID and imported scoped evidence",{timeout:160000},async()=>{
 const fixture=await openDisposableBank()
 const client=new Client({name:"Correlation MCP integration",version:"1.0.0"})
 try{
  await client.connect(new StdioClientTransport({command:process.execPath,args:["scripts/qa-mcp.mjs"],cwd:process.cwd(),env:{PATH:process.env.PATH??"",HOME:process.env.HOME??"",FINTEST_QA_PORT:String(fixture.port),FINTEST_KAFKA_BROKER:process.env.FINTEST_KAFKA_BROKER??"127.0.0.1:19092",FINTEST_ELASTIC_URL:process.env.FINTEST_ELASTIC_URL??"http://127.0.0.1:19200",FINTEST_KIBANA_URL:process.env.FINTEST_KIBANA_URL??"http://127.0.0.1:15601"},stderr:"pipe"}))
  const call=async(name,args={})=>{
   const r=await client.callTool({name,arguments:args})
   assert.equal(r.isError??false,false,JSON.stringify(r.content));return r.structuredContent
  }
  await call("qa_sign_in",{action:"register",email:"correlation-"+randomUUID()+"@example.test",password:"SyntheticPassword123",name:"Correlation learner"})
  const result=await call("qa_run_automated",{suite:"correlation"})
  assert.equal(result.report.status,"passed")
  assert.equal(result.report.summary.passed,19)
  const evidence=result.report.correlationEvidence.correlation
  for(const component of ["http","audit","consumer","kafka"])assert.ok(evidence.sample.some(r=>r.component===component&&r.sourceRequestId===evidence.sourceRequestId))
  assert.ok(evidence.sample.some(r=>r.component==="kafka"&&r.requestId===evidence.workerRequestId&&r.topic&&r.offset))
  const ws=(await call("qa_workspace")).data
  assert.equal(ws.runs[0].source,"IMPORTED")
  assert.equal(ws.results.filter(r=>r.run_id===result.run.id).length,19)
  assert.equal(JSON.parse(ws.results.find(r=>r.title==="CORR-05_EXACT_WORKER_CORRELATION").evidence).sourceRequestId,evidence.sourceRequestId)
  assert.equal((await fixture.api("/api/qa")).data.runs.length,0)
 }finally{await client.close();await fixture.close()}
})
