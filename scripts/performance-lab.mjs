// Standalone actual k6 lab: fresh in-memory DB, ephemeral loopback server, no target argument.
import { createServer } from "node:http"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { randomBytes,randomUUID } from "node:crypto"
import { mkdtemp,readFile,writeFile,rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { openLocalDatabase } from "./local-db.mjs"
import { makeHandler } from "../server/http.ts"
import { performanceProfile,assertLocalPerformance } from "./performance/profiles.mjs"
import { summarizePerformance } from "./performance/report.mjs"

const exec=promisify(execFile)
const runId=randomUUID(),startedAt=new Date().toISOString()
const envelope={runId,suite:"performance",environment:"local-disposable-pglite",startedAt}
let pg,server,temp,report
try {
  if(process.argv.length>3)throw Error("Only one profile argument is supported")
  const profile=performanceProfile(process.argv[2]??"load")
  assertLocalPerformance(process.env)
  temp=await mkdtemp(join(tmpdir(),"fintest-k6-"))
  const env={PATH:process.env.PATH??"",HOME:temp,TMPDIR:temp,TEMP:temp,TMP:temp,...(process.env.SystemRoot?{SystemRoot:process.env.SystemRoot}:{}),K6_NO_USAGE_REPORT:"true"}
  // Re-use installed official binary via PATH; no shell, no automatic network install.
  const {stdout:versionOut}=await exec("k6",["version"],{env,timeout:5000,maxBuffer:4096})
  const version=versionOut.trim().split("\n")[0].slice(0,160)
  if(!/^k6 v\d+\.\d+\.\d+/.test(version))throw Error("Official k6 executable not detected")
  const capability=randomBytes(32).toString("hex")
  pg=await openLocalDatabase()
  const db={query:(sql,args)=>pg.query(sql,args),transaction:fn=>pg.transaction(tx=>fn(tx))}
  const handlers=new Map(["auth","accounts","transfers","transactions"].map(name=>["/api/"+name,makeHandler(name,db,false,false)]))
  const calls={accounts:0,ledger:0}
  let seeding=true
  server=createServer((req,res)=>{
    const path=req.url
    if(req.headers["x-fintest-performance"]!==capability){res.writeHead(403);res.end();return}
    if(!seeding){
      const key=path==="/api/accounts"?"accounts":path==="/api/transactions"?"ledger":null
      if(req.method!=="GET"||!key||calls[key]>=profile.expectedRequests/2){res.writeHead(403);res.end();return}
      calls[key]++
    }
    const handler=handlers.get(path)
    if(!handler){res.writeHead(404);res.end();return}
    void handler(req,res)
  })
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)})
  const origin="http://127.0.0.1:"+server.address().port
  async function setupRequest(path,method,cookie,body){
    const response=await fetch(origin+path,{method,redirect:"error",signal:AbortSignal.timeout(5000),headers:{"X-FinTest-Performance":capability,...(cookie?{Cookie:cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})})
    if(!response.ok)throw Error("Synthetic fixture setup failed: "+path+" "+response.status)
    return {data:(await response.json()).data,cookie:response.headers.get("set-cookie")?.split(";")[0]}
  }
  const fixtures=[]
  for(let i=0;i<profile.vus;i++){
    const user=await setupRequest("/api/auth","POST",null,{action:"register",name:"Performance learner",email:randomUUID()+"@example.test",password:"Synthetic"+randomUUID()})
    const cookie=user.cookie
    if(!cookie)throw Error("Missing local synthetic session")
    const a=(await setupRequest("/api/accounts","GET",cookie)).data
    const accountId=a.accounts[0].id
    const t=(await setupRequest("/api/transfers","POST",cookie,{sourceAccountId:accountId,destinationAccountId:a.recipients[0].id,amount:"1.00",idempotencyKey:randomUUID()})).data
    fixtures.push({cookie,accountId,transferId:t.id})
  }
  // Lock measured phase to two GET endpoints and the exact request budget.
  seeding=false
  const summaryPath=join(temp,"summary.json"),configPath=join(temp,"config.json")
  await writeFile(configPath,"{}")
  let exitCode=0
  try {
    await exec("k6",["run","--config",configPath,"--no-usage-report","--quiet",fileURLToPath(new URL("./performance/read-load.js",import.meta.url))],{
      env:{...env,FINTEST_PERF_ORIGIN:origin,FINTEST_PERF_CAPABILITY:capability,FINTEST_PERF_FIXTURES:JSON.stringify(fixtures),FINTEST_PERF_PROFILE:profile.name,FINTEST_PERF_SUMMARY:summaryPath},
      timeout:45000,maxBuffer:2*1024*1024,
    })
  } catch(error) {exitCode=typeof error.code==="number"?error.code:null}
  const raw=JSON.parse(await readFile(summaryPath,"utf8"))
  report=summarizePerformance(raw,profile,calls,version,exitCode)
} catch(error){
  report={status:"failed",checks:[],summary:{total:0,passed:0,failed:0,skipped:0},runnerError:String(error.message??error).slice(0,500)}
} finally{
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
  if(pg)await pg.close()
  if(temp)await rm(temp,{recursive:true,force:true})
}
process.stdout.write(JSON.stringify({...envelope,...report,finishedAt:new Date().toISOString()},null,2)+"\n")
process.exitCode=report.status==="passed"?0:1
