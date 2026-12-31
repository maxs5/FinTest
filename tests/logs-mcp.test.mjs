import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { openDisposableBank } from "../scripts/disposable-bank.mjs"
import { localOrigin } from "../scripts/observability/elastic.mjs"

test("LOG-MCP-01: real SDK launches Elastic/Kibana suite and imports actual results into scoped workspace",{timeout:140000},async()=>{
  const elastic=localOrigin(process.env.FINTEST_ELASTIC_URL,19200)
  const kibana=localOrigin(process.env.FINTEST_KIBANA_URL,15601)
  const owner=await openDisposableBank()
  const client=new Client({name:"FinTest logs MCP integration",version:"1.0.0"})
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,args:["scripts/qa-mcp.mjs"],cwd:process.cwd(),env:{PATH:process.env.PATH??"",HOME:process.env.HOME??"",FINTEST_QA_PORT:String(owner.port),FINTEST_ELASTIC_URL:elastic,FINTEST_KIBANA_URL:kibana},stderr:"pipe"}))
    const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});assert.equal(r.isError??false,false,JSON.stringify(r.content));return r.structuredContent}
    await call("qa_sign_in",{action:"register",email:"logs-mcp-"+randomUUID()+"@example.test",password:"SyntheticPassword123!",name:"Logs MCP learner"})
    const result=await call("qa_run_automated",{suite:"logs"})
    assert.equal(result.report.status,"passed")
    assert.equal(result.report.summary.total,12)
    assert.equal(result.report.summary.passed,12)
    assert.equal(result.report.logsEvidence.license,"basic")
    assert.equal(result.report.logsEvidence.cleanup.status,"CLEANED")
    const ws=(await call("qa_workspace")).data
    assert.equal(ws.runs[0].source,"IMPORTED")
    assert.equal(ws.results.filter(r=>r.run_id===result.run.id).length,12)
    assert.equal((await owner.api("/api/qa")).data.runs.length,0)
  }finally{await client.close();await owner.close()}
})
