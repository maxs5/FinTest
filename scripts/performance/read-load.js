// This script is invoked only by the guarded runner. It has no external target.
import http from "k6/http"
import { check, sleep } from "k6"

const base=__ENV.FINTEST_PERF_ORIGIN
const capability=__ENV.FINTEST_PERF_CAPABILITY
const fixtures=JSON.parse(__ENV.FINTEST_PERF_FIXTURES || "[]")
const profile=__ENV.FINTEST_PERF_PROFILE
const settings=profile==="smoke"?{vus:1,iterations:5}:profile==="load"?{vus:5,iterations:10}:null
if (!settings || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(base||"") || !/^[a-f0-9]{64}$/.test(capability||"") || fixtures.length!==settings.vus || !__ENV.FINTEST_PERF_SUMMARY) throw Error("Guarded local runner required")
export const options={
  scenarios:{read:{executor:"per-vu-iterations",...settings,maxDuration:"30s",gracefulStop:"0s"}},
  thresholds:{
    http_req_failed:["rate==0"],
    checks:["rate==1"],
    http_req_duration:["p(95)<1500"],
    "http_req_duration{name:accounts}":["p(95)<1500"],
    "http_req_duration{name:ledger}":["p(95)<1500"],
  },
  summaryTrendStats:["avg","min","med","max","p(90)","p(95)","p(99)"],
  maxRedirects:0,
}
function payload(response){
  try {return response.json().data} catch {return null}
}
export default function(){
  const f=fixtures[__VU-1]
  if(!f)throw Error("Missing isolated VU fixture")
  const headers={Cookie:f.cookie,"X-FinTest-Performance":capability}
  const a=http.get(base+"/api/accounts",{headers,redirects:0,timeout:"5s",tags:{name:"accounts"}})
  const account=payload(a)
  check(a,{"accounts returns 200":r=>r.status===200,"account belongs to this VU and matches seeded balance":()=>Array.isArray(account?.accounts)&&account.accounts.length===1&&account.accounts[0].id===f.accountId&&account.accounts[0].balance==="99999.00000000"})
  const l=http.get(base+"/api/transactions",{headers,redirects:0,timeout:"5s",tags:{name:"ledger"}})
  const ledger=payload(l)
  check(l,{"ledger returns 200":r=>r.status===200,"ledger contains only own initial deposit and seeded debit":()=>Array.isArray(ledger)&&ledger.length===2&&ledger.every(row=>row.account_id===f.accountId)&&ledger.some(row=>row.type==="DEPOSIT"&&row.direction==="CREDIT"&&row.amount==="100000.00000000")&&ledger.some(row=>row.reference===f.transferId&&row.direction==="DEBIT"&&row.amount==="1.00000000")})
  sleep(0.05)
}
export function handleSummary(data){
  return {[__ENV.FINTEST_PERF_SUMMARY]:JSON.stringify(data)}
}
