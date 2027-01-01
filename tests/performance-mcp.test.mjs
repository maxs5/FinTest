import { after,before,test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { fileURLToPath } from "node:url"
const root=fileURLToPath(new URL("../",import.meta.url))
let lab,client,base
before(async()=>{
 lab=spawn(process.execPath,["--experimental-transform-types","scripts/serve-lab.mjs"],{cwd:root,env:{...process.env,LAB_PORT:"0"},stdio:["ignore","pipe","pipe"]})
 lab.stderr.on("data",()=>{})
 const port=await new Promise((resolve,reject)=>{
  let buffer=""
  const timer=setTimeout(()=>reject(Error("Disposable lab timeout")),30000)
  lab.stdout.on("data",d=>{buffer+=String(d);const found=buffer.match(/127\.0\.0\.1:(\d+)/);if(found){clearTimeout(timer);resolve(found[1])}})
  lab.once("exit",code=>{clearTimeout(timer);reject(Error("Disposable lab exited "+code))})
 })
 base="http://127.0.0.1:"+port
 client=new Client({name:"performance-integration",version:"1.0.0"})
 await client.connect(new StdioClientTransport({command:process.execPath,args:["scripts/qa-mcp.mjs"],cwd:root,env:{PATH:process.env.PATH??"",HOME:process.env.HOME??"",FINTEST_QA_PORT:port},stderr:"pipe"}))
})
after(async()=>{if(client)await client.close();if(lab&&!lab.killed)lab.kill("SIGTERM")})
async function call(name,args={}){
 const response=await client.callTool({name,arguments:args})
 assert.equal(response.isError??false,false,JSON.stringify(response.content))
 return response.structuredContent
}
test("PERF-MCP: agent runs real local k6, imports measured evidence and never modifies learner bank",async()=>{
 await call("qa_sign_in",{action:"register",email:"performance-mcp@example.test",name:"Performance learner",password:"SyntheticPerformance123"})
 const session=await fetch(base+"/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"login",email:"performance-mcp@example.test",password:"SyntheticPerformance123"})})
 const cookie=session.headers.get("set-cookie").split(";")[0]
 const accounts=async()=> (await (await fetch(base+"/api/accounts",{headers:{Cookie:cookie}})).json()).data
 const beforeBank=await accounts()
 const req=(await call("qa_create_requirement",{title:"Performance practice",specification:"Local p95 below practice threshold"})).data
 const tc=(await call("qa_create_case",{requirementId:req.id,title:"Local p95",steps:"Run isolated k6 load",expected:"p95 below practice threshold",priority:"HIGH",automationRef:"PERF: aggregate p95"})).data
 const report=await call("qa_run_automated",{suite:"performance"})
 assert.equal(report.report.status,"passed")
 assert.equal(report.report.performanceEvidence.metrics.requests,100)
 assert.equal(report.report.performanceEvidence.metrics.httpErrorRate,0)
 assert.equal(report.report.performanceEvidence.metrics.checkRate,1)
 const ws=(await call("qa_workspace")).data
 const run=ws.runs.find(r=>r.id===report.run.id)
 assert.equal(run.source,"IMPORTED")
 const results=ws.results.filter(r=>r.run_id===run.id)
 assert.equal(results.length,7)
 assert.equal(results.every(r=>r.status==="PASSED"),true)
 const linked=results.find(r=>r.title==="PERF: aggregate p95")
 assert.equal(linked.case_id,tc.id)
 const p95=JSON.parse(linked.evidence)
 assert.equal(p95.p95Ms,report.report.performanceEvidence.metrics.p95Ms)
 assert.deepEqual(await accounts(),beforeBank)
 await call("qa_sign_in",{action:"register",email:"other-performance@example.test",name:"Other learner",password:"SyntheticPerformance123"})
 assert.equal((await call("qa_workspace")).data.runs.length,0)
})
