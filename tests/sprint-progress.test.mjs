import test from "node:test"
import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {sprintProgress} from "../src/features/lab/sprintProgress.ts"
const req=(id)=>({id,status:"READY"})
const run=(id,release_id,source,title)=>({id,release_id,source,title})
const result=(id,run_id,case_id,status,evidence="",request_id=null)=>({id,run_id,case_id,status,evidence,request_id})
test("SPRINT-01: scoped progress derives from actual records, no unrelated or empty evidence counted",()=>{
 const workspace={
  releases:[{id:"r1"},{id:"r2"}],
  requirements:[req("q1"),req("q2")],
  cases:[{id:"c1",requirement_id:"q1"},{id:"c2",requirement_id:"q2"},{id:"c3",requirement_id:"q1"}],
  runs:[run("m1","r1","MANUAL"),run("m2","r2","MANUAL"),run("i1","r1","IMPORTED","Imported logs report"),run("m3","r1","MANUAL")],
  results:[result("a","m1","c1","FAILED","actual mismatch","id"),result("b","m1","c2","PASSED","other requirement","id"),result("c","m2","c1","PASSED","retest","id"),result("d","m3","c3","SKIPPED"),result("e","i1","c1","PASSED","supplied"),result("f","m3","c1","PASSED","  ")],
  bugs:[{id:"bug",result_id:"a",status:"VERIFIED",retest_result_id:"c"},{id:"unrelated",result_id:"b",status:"VERIFIED",retest_result_id:"c"}]
 }
 const p=sprintProgress(workspace,"r1","q1")
 assert.equal(p.cases,2);assert.equal(p.manualRuns,2);assert.equal(p.manualResults,3)
 assert.equal(p.recorded,1);assert.equal(p.withRequestId,1);assert.equal(p.failures,1)
 assert.equal(p.documentedFailures,1);assert.equal(p.verifiedRetests,1);assert.equal(p.linkedImportedResults,1)
 assert.equal(p.importedSuites.find(x=>x.suite==="logs").count,1)
 const missing=sprintProgress(workspace,"not-owned","q1")
 assert.equal(missing.manualResults,0);assert.equal(missing.linkedImportedResults,0)
 assert.equal(sprintProgress(workspace,"r1","missing").cases,0)
})
test("SPRINT-02: Postman collection uses known public contract, no stored credentials or populated transfer",async()=>{
 const collection=JSON.parse(await readFile("public/postman/FinTest-QA.postman_collection.json","utf8"))
 const openapi=JSON.parse(await readFile("public/openapi.json","utf8"))
 assert.equal(collection.variable.find(v=>v.key==="baseUrl").value,"http://127.0.0.1:4174")
 for(const {request} of collection.item){
  const path=request.url.split("?")[0].replace("{{baseUrl}}","")
  assert.ok(openapi.paths[path]?.[request.method.toLowerCase()],path)
  assert.ok(!request.header.some(h=>["authorization","cookie"].includes(h.key.toLowerCase())))
  if(request.method==="POST"){
   const body=JSON.parse(request.body.raw)
   if(path==="/api/auth")assert.deepEqual(body,{action:"login",email:"",password:""})
   else assert.deepEqual([body.sourceAccountId,body.destinationAccountId,body.amount,body.idempotencyKey],["","","",""])
  }
 }
})
