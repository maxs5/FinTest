import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { validateApiContract } from "../shared/api-contract.ts"
const spec=JSON.parse(await readFile(new URL("../public/openapi.json",import.meta.url),"utf8"))
const id="00000000-0000-4000-8000-000000000001"
const account={id,currency:"EUR",balance:"100.00",available_balance:"100.00",status:"ACTIVE"}
const payload={data:{accounts:[account],recipients:[{id,currency:"EUR",name:"Recipient"}]},meta:{requestId:id}}
const validate=(overrides={},doc=spec)=>validateApiContract(doc,{
 method:"GET",path:"/api/accounts",status:200,contentType:"application/json; charset=utf-8",requestId:id,bodyText:JSON.stringify(payload),...overrides
})
test("CONTRACT-01: documented real shape validates; missing required fields, type and invalid UUID fail",()=>{
 assert.equal(validate().outcome,"PASSED")
 for(const wrong of [{...account,balance:5},{...account,id:"bad"},{...account,status:"OTHER"},{...account,extra:"undocumented"}]){
  const r=validate({bodyText:JSON.stringify({...payload,data:{...payload.data,accounts:[wrong]}})})
  assert.equal(r.outcome,"FAILED",JSON.stringify(r));assert.ok(r.issues.some(i=>i.path.startsWith("/data/accounts/0")))
 }
 const missing={...account};delete missing.balance
 assert.equal(validate({bodyText:JSON.stringify({...payload,data:{...payload.data,accounts:[missing]}})}).outcome,"FAILED")
})
test("CONTRACT-02: distinguish actual HTTP status, documented errors, invalid JSON and content type",()=>{
 const denied=validate({status:401,bodyText:JSON.stringify({error:"UNAUTHENTICATED",meta:{requestId:id}})})
 assert.equal(denied.outcome,"PASSED",JSON.stringify(denied));assert.equal(denied.httpStatus,401)
 assert.equal(validate({status:418}).issues[0].code,"STATUS_UNDOCUMENTED")
 assert.equal(validate({contentType:"text/html"}).issues[0].code,"CONTENT_TYPE_MISMATCH")
 assert.equal(validate({bodyText:"{"}).issues[0].code,"INVALID_JSON")
 assert.equal(validate({path:"/api/accounts?x=1"}).outcome,"PASSED")
})
test("CONTRACT-03: missing schema or operation cannot become green; invalid reference fails closed",()=>{
 assert.equal(validate({path:"/api/events"}).outcome,"PARTIAL")
 assert.equal(validate({path:"/api/unknown"}).outcome,"NOT_CHECKED")
 const broken=structuredClone(spec)
 broken.paths["/api/accounts"].get.responses["200"].content["application/json"].schema={$ref:"https://example.test/schema"}
 assert.equal(validate({},broken).outcome,"NOT_CHECKED")
 assert.equal(validate({},null).outcome,"NOT_CHECKED")
})
test("CONTRACT-04: existing oneOf, const, formats, nullable fields and scoped comparison schema compile",()=>{
 const r=validate({path:"/api/qa",bodyText:JSON.stringify({data:{requirements:[],cases:[],releases:[],runs:[],results:[],bugs:[]},meta:{requestId:id}})})
 assert.equal(r.outcome,"PASSED",JSON.stringify(r))
 const health=validate({path:"/api/health",bodyText:JSON.stringify({status:"ok",environment:"local-disposable",build:{environment:"LOCAL",deploymentEnvironment:null,commit:null}})})
 assert.equal(health.outcome,"PASSED",JSON.stringify(health))
 const card={data:[{id,account_id:id,last4:"1234",status:"ACTIVE",currency:"EUR",spending_limit:null,daily_spent:"0"}],meta:{requestId:id}}
 assert.equal(validate({path:"/api/cards",bodyText:JSON.stringify(card)}).outcome,"PASSED")
})

test("CONTRACT-05: every documented JSON response schema compiles; absence is not a pass",()=>{
 let checked=0
 for(const [path,operations] of Object.entries(spec.paths)){
  for(const [method,operation] of Object.entries(operations)){
   for(const [status,entry] of Object.entries(operation.responses??{})){
    if(!/^\d{3}$/.test(status))continue
    const response=entry.$ref?spec.components.responses[entry.$ref.split("/").at(-1)]:entry
    if(!response?.content?.["application/json"]?.schema)continue
    const report=validate({method,path,status:Number(status),bodyText:"null"})
    assert.equal(report.schemaChecked,true,JSON.stringify(report));checked++
   }
  }
 }
 assert.ok(checked>=100)
})
