// Turn real aggregated k6 metrics into importable, bounded QA evidence. Never invent missing samples.
const number=value=>typeof value==="number"&&Number.isFinite(value)&&value>=0?value:null
const metric=(data,key)=>data?.metrics?.[key]?.values
const value=(data,key,stat)=>number(metric(data,key)?.[stat])
const threshold=(data,key,expression)=>data?.metrics?.[key]?.thresholds?.[expression]?.ok===true
export function summarizePerformance(data,profile,serverCalls,version,exitCode){
  const requests=value(data,"http_reqs","count")
  const iterations=value(data,"iterations","count")
  const p95Ms=value(data,"http_req_duration","p(95)")
  const rps=value(data,"http_reqs","rate")
  const httpErrorRate=value(data,"http_req_failed","rate")
  const checkRate=value(data,"checks","rate")
  const rawChecks=data?.root_group?.checks
  const observedChecks=(Array.isArray(rawChecks)?rawChecks:Object.values(rawChecks??{})).map(c=>({name:String(c.name??"").slice(0,100),passes:number(c.passes),fails:number(c.fails)}))
  const accountsP95Ms=value(data,"http_req_duration{name:accounts}","p(95)")
  const ledgerP95Ms=value(data,"http_req_duration{name:ledger}","p(95)")
  const p99Ms=value(data,"http_req_duration","p(99)")
  const metrics={requests,iterations,rps,p95Ms,p99Ms,httpErrorRate,checkRate,accountsP95Ms,ledgerP95Ms}
  const countOK=requests===profile.expectedRequests&&iterations===profile.vus*profile.iterations&&serverCalls.accounts===profile.expectedRequests/2&&serverCalls.ledger===profile.expectedRequests/2
  const checks=[]
  function result(name,ok,details){
    checks.push({name:"PERF: "+name,status:ok?"passed":"failed",durationMs:null,evidence:JSON.stringify(details)})
  }
  result("exact bounded execution",countOK,{requests,iterations,serverCalls,expectedRequests:profile.expectedRequests})
  result("no HTTP failures",httpErrorRate===0&&threshold(data,"http_req_failed","rate==0"),{httpErrorRate,threshold:"rate==0"})
  result("owned fixture checks",checkRate===1&&threshold(data,"checks","rate==1"),{checkRate,threshold:"rate==1",observedChecks})
  result("aggregate p95",p95Ms!==null&&p95Ms<1500&&p99Ms!==null&&rps!==null&&rps>0&&threshold(data,"http_req_duration","p(95)<1500"),{p95Ms,p99Ms,rps,threshold:"p(95)<1500"})
  result("accounts p95",accountsP95Ms!==null&&accountsP95Ms<1500&&threshold(data,"http_req_duration{name:accounts}","p(95)<1500"),{accountsP95Ms,threshold:"p(95)<1500"})
  result("ledger p95",ledgerP95Ms!==null&&ledgerP95Ms<1500&&threshold(data,"http_req_duration{name:ledger}","p(95)<1500"),{ledgerP95Ms,threshold:"p(95)<1500"})
  result("k6 process exit",exitCode===0,{exitCode})
  const passed=checks.filter(c=>c.status==="passed").length
  return {status:passed===checks.length?"passed":"failed",checks,summary:{total:checks.length,passed,failed:checks.length-passed,skipped:0},performanceEvidence:{engine:"grafana-k6",version,profile,metrics,observedChecks,serverCalls,thresholdP95Ms:1500}}
}
