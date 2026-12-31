import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { openDisposableBank } from "../scripts/disposable-bank.mjs"
import { localBroker } from "../scripts/kafka/broker.mjs"

test("KAFKA-MCP-01: SDK starts real Kafka suite and imports evidence in a different disposable learner",{timeout:140000},async()=>{
  const broker=localBroker(process.env.FINTEST_KAFKA_BROKER).address
  const fixture=await openDisposableBank()
  const client=new Client({name:"FinTest Kafka MCP integration test",version:"1.0.0"})
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,args:["scripts/qa-mcp.mjs"],cwd:process.cwd(),env:{PATH:process.env.PATH??"",HOME:process.env.HOME??"",FINTEST_QA_PORT:String(fixture.port),FINTEST_KAFKA_BROKER:broker},stderr:"pipe"}))
    const call=async(name,args={})=>{
      const r=await client.callTool({name,arguments:args})
      assert.equal(r.isError??false,false,JSON.stringify(r.content));return r.structuredContent
    }
    await call("qa_sign_in",{action:"register",email:"kafka-mcp-"+randomUUID()+"@example.test",password:"SyntheticPassword123!",name:"Kafka MCP learner"})
    const result=await call("qa_run_automated",{suite:"kafka"})
    assert.equal(result.report.status,"passed")
    assert.equal(result.report.summary.total,11)
    assert.equal(result.report.summary.passed,11)
    assert.equal(result.report.kafkaEvidence.transport,"Apache Kafka")
    assert.equal(result.report.kafkaEvidence.records.length,14)
    const ws=(await call("qa_workspace")).data
    assert.equal(ws.runs[0].source,"IMPORTED")
    assert.equal(ws.results.filter(r=>r.run_id===result.run.id).length,11)
    assert.equal((await fixture.api("/api/qa")).data.runs.length,0)
  }finally{await client.close();await fixture.close()}
})
