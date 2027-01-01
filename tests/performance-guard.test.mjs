import test from "node:test"
import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {performanceProfile,assertLocalPerformance} from "../scripts/performance/profiles.mjs"
import {summarizePerformance} from "../scripts/performance/report.mjs"

test("PERF-GUARD-01: fixed request budgets, no arbitrary profile, hosted or configured DB refused",()=>{
 assert.deepEqual(performanceProfile("smoke"),{name:"smoke",vus:1,iterations:5,expectedRequests:10})
 assert.deepEqual(performanceProfile("load"),{name:"load",vus:5,iterations:10,expectedRequests:100})
 for(const name of ["constructor","stress","https://example.test","load --vus 100",null])assert.throws(()=>performanceProfile(name))
 for(const key of ["VERCEL","VERCEL_ENV","FINTEST_ENVIRONMENT","DATABASE_URL","DB_URL","NEON_DATABASE_URL"])assert.throws(()=>assertLocalPerformance({[key]:"configured"}))
 assert.doesNotThrow(()=>assertLocalPerformance({}))
})
test("PERF-GUARD-02: missing samples, incomplete execution or failed thresholds cannot pass",()=>{
 const p=performanceProfile("load")
 const calls={accounts:50,ledger:50}
 const metrics={
  http_reqs:{values:{count:100,rate:10}},
  iterations:{values:{count:50}},
  http_req_failed:{values:{rate:0},thresholds:{"rate==0":{ok:true}}},
  checks:{values:{rate:1},thresholds:{"rate==1":{ok:true}}},
  http_req_duration:{values:{"p(95)":20,"p(99)":30},thresholds:{"p(95)<1500":{ok:true}}},
  "http_req_duration{name:accounts}":{values:{"p(95)":21},thresholds:{"p(95)<1500":{ok:true}}},
  "http_req_duration{name:ledger}":{values:{"p(95)":22},thresholds:{"p(95)<1500":{ok:true}}},
 }
 assert.equal(summarizePerformance({metrics},p,calls,"control",0).status,"passed")
 assert.equal(summarizePerformance({metrics:{}},p,calls,"control",0).status,"failed")
 assert.equal(summarizePerformance({metrics},p,{...calls,ledger:49},"control",0).status,"failed")
 assert.equal(summarizePerformance({metrics},p,calls,"control",99).status,"failed")
 const bad=structuredClone(metrics);bad.http_req_duration.thresholds["p(95)<1500"].ok=false
 assert.equal(summarizePerformance({metrics:bad},p,calls,"control",0).status,"failed")
})
test("PERF-GUARD-03: no hosted route or cloud-mode invocation, read-only measured phase",async()=>{
 const runner=await readFile(new URL("../scripts/performance-lab.mjs",import.meta.url),"utf8")
 const script=await readFile(new URL("../scripts/performance/read-load.js",import.meta.url),"utf8")
 const deployment=await readFile(new URL("../vercel.json",import.meta.url),"utf8")
 assert.match(runner,/server\.listen\(0,"127\.0\.0\.1"/)
 assert.match(runner,/openLocalDatabase\(\)/)
 assert.match(runner,/req\.method!=="GET"\|\|!key\|\|calls\[key\]>=profile\.expectedRequests\/2/)
 assert.match(runner,/--no-usage-report/)
 assert.doesNotMatch(script,/http\.(post|put|patch|del)\(/)
 assert.doesNotMatch(deployment,/performance/)
})

test("PERF-GUARD-04: actual CLI rejects external argument and hosted env before invoking k6",async()=>{
 const {spawnSync}=await import("node:child_process")
 for(const [name,env] of [["https://example.test",{PATH:process.env.PATH??""}],["smoke",{PATH:process.env.PATH??"",VERCEL:"1"}]]){
  const result=spawnSync(process.execPath,["--experimental-transform-types","scripts/performance-lab.mjs",name],{env,encoding:"utf8",timeout:10000})
  assert.equal(result.status,1)
  const report=JSON.parse(result.stdout)
  assert.equal(report.status,"failed");assert.equal(report.checks.length,0)
  assert.match(report.runnerError,/Only smoke or load|disposable local database/)
 }
})
