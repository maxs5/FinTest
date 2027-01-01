// Free provider-neutral command interface for a coding/QA agent.
// No arbitrary command execution, secrets, remote targets or production data.
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { readFileSync, rmSync } from "node:fs"
import { resolve } from "node:path"
import { randomUUID } from "node:crypto"
const root = fileURLToPath(new URL("../",import.meta.url))
const catalog = {
  protocolVersion: "1.0",
  environment: "local-disposable-pglite",
  requirements: "docs/qa-agent-workflow.md",
  openapi: "public/openapi.json",
  suites: [
    {id:"regression", description:"Real HTTP + PostgreSQL-compatible integration checks: auth, ownership, transfer, cards, payments, exchange, ledger, audit, scoped access, transactional outbox and simulated consumer failure, practice tickets, isolated release candidates and bounded SQL snapshots and correlated trace evidence and read-only consistency assertions; actual OpenAPI response contract validation",readOnlyOutsideSandbox:true},
    {id:"kafka",description:"Real loopback Apache Kafka: disposable bank outbox, duplicate delivery, retry, dead-letter, redrive, consumer offsets and request trace",prerequisites:["Running loopback broker; see docs/kafka-lab.md"],readOnlyOutsideSandbox:true},
    {id:"logs",description:"Real Elasticsearch + Kibana Basic: HTTP 503, payment audit, retry, Request ID, exact index and data view",prerequisites:["Dedicated local Elastic Basic 9.6.0 stack; see docs/logs-lab.md"],readOnlyOutsideSandbox:true},
    {id:"correlation",description:"Actual local Kafka + Elastic/Kibana on the same disposable bank and Request ID",prerequisites:["Loopback Kafka and Elastic Basic stack"],readOnlyOutsideSandbox:true},
    {id:"performance",description:"Real local k6 HTTP load on a fresh isolated synthetic bank; fixed five VUs and ten iterations each",prerequisites:["Official k6 executable on PATH"],readOnlyOutsideSandbox:true},
    {id:"security",description:"Fixed real local HTTP checks of access control, role boundaries, session expiry and revocation; fresh synthetic fixture only",readOnlyOutsideSandbox:true},
    {id:"browser",description:"Real Playwright Chromium workflow against local disposable server: registration, freeze, payment replay, lost response and FX",prerequisites:["pnpm build","pnpm exec playwright install chromium"],readOnlyOutsideSandbox:true},
  ],
  guardrails:["No production or remote targets","No arbitrary shell or SQL input","Never report unexecuted tests as passed","Human reviews patches before merge"],
}
const [action,suite,...extra]=process.argv.slice(2)
function emit(value){process.stdout.write(JSON.stringify(value,null,2)+"\n")}
function browserReport(){
  const report=JSON.parse(readFileSync(resolve(root,"test-results/browser-report.json"),"utf8"))
  const checks=[]
  function visit(s){
    for(const spec of s.specs??[]){
      for(const test of spec.tests??[]){
        const result=test.results?.at(-1)
        const status=test.status==="expected"&&result?.status==="passed"?"passed":test.status==="skipped"?"skipped":"failed"
        checks.push({name:spec.title,status,durationMs:result?.duration??null,...(result?.error?.message?{error:result.error.message}:{})})
      }
    }
    for(const child of s.suites??[])visit(child)
  }
  for(const s of report.suites??[])visit(s)
  return {checks,summary:{total:checks.length,passed:checks.filter(x=>x.status==="passed").length,failed:checks.filter(x=>x.status==="failed").length,skipped:checks.filter(x=>x.status==="skipped").length}}
}
if(action==="list"&&!suite){emit(catalog)}
else if(action==="run"&&["regression","browser","kafka","logs","performance","security","correlation"].includes(suite)&&(!extra.length||(suite==="correlation"&&extra.length===1&&extra[0]==="--keep"))){
  const runId=randomUUID(),startedAt=new Date().toISOString(),browser=suite==="browser",kafka=suite==="kafka",logs=suite==="logs",performance=suite==="performance",security=suite==="security",correlation=suite==="correlation",localEvidence=kafka||logs||correlation
  if(browser)rmSync(resolve(root,"test-results/browser-report.json"),{force:true})
  const result=spawnSync(process.execPath,browser?["node_modules/@playwright/test/cli.js","test"]:performance?["--experimental-transform-types","scripts/performance-lab.mjs","load"]:security?["--experimental-transform-types","scripts/security-lab.mjs"]:localEvidence?["--experimental-transform-types",(kafka||correlation)?"scripts/kafka-lab.mjs":"scripts/log-lab.mjs",...(correlation?["--correlate",...(extra[0]==="--keep"?["--keep-index","--keep-topics"]:[])]:[])]:["--experimental-transform-types","--test","--test-reporter=./scripts/qa-json-reporter.mjs","tests/lab.test.mjs"],{
    cwd:root,encoding:"utf8",timeout:150000,maxBuffer:4*1024*1024,
    // DB_URL and AI provider secrets are not inherited by the isolated runner.
    env:{PATH:process.env.PATH??"",HOME:process.env.HOME??"",TZ:"UTC",NODE_NO_WARNINGS:"1",...(browser&&process.env.PLAYWRIGHT_BROWSERS_PATH?{PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH}:{}),...(browser&&process.env.FINTEST_CHROMIUM_PATH?{FINTEST_CHROMIUM_PATH:process.env.FINTEST_CHROMIUM_PATH}:{}),...((kafka||correlation)&&process.env.FINTEST_KAFKA_BROKER?{FINTEST_KAFKA_BROKER:process.env.FINTEST_KAFKA_BROKER}:{}),...((logs||correlation)&&process.env.FINTEST_ELASTIC_URL?{FINTEST_ELASTIC_URL:process.env.FINTEST_ELASTIC_URL}:{}),...((logs||correlation)&&process.env.FINTEST_KIBANA_URL?{FINTEST_KIBANA_URL:process.env.FINTEST_KIBANA_URL}:{}),...(performance&&process.env.SystemRoot?{SystemRoot:process.env.SystemRoot}:{})},
  })
  let report
  try {
    report=browser?browserReport():JSON.parse(result.stdout)
    if(localEvidence){
      const checks=(report.checks??[]).map(c=>({name:c.id,status:c.status.toLowerCase(),durationMs:null,...(correlation&&report.correlation?{evidence:JSON.stringify({sourceRequestId:report.correlation.sourceRequestId,workerRequestId:report.correlation.workerRequestId,index:report.correlation.index,brokerRunId:report.correlation.brokerRunId})}:{})}))
      if(report.status!=="PASSED"&&checks.length&&!checks.some(c=>c.status==="failed"))checks.push({name:suite.toUpperCase()+"-LAB: runtime failure",status:"failed",durationMs:null,error:String(report.error??"Local suite failed").slice(0,2000)})
      report={checks,summary:{total:checks.length,passed:checks.filter(c=>c.status==="passed").length,failed:checks.filter(c=>c.status==="failed").length,skipped:0},localEvidence:report}
    }
  } catch {report=null}
  const ok=result.status===0 && report?.summary?.total>0 && report.summary.failed===0 && report.summary.skipped===0
  emit({runId,suite,environment:catalog.environment,startedAt,finishedAt:new Date().toISOString(),status:ok?"passed":"failed",exitCode:result.status,checks:report?.checks??[],summary:report?.summary??{total:0,passed:0,failed:0,skipped:0},...(localEvidence&&report?.localEvidence?{[correlation?"correlationEvidence":kafka?"kafkaEvidence":"logsEvidence"]:report.localEvidence}:{}),...(localEvidence&&report?.localEvidence?.error?{runnerError:report.localEvidence.error}:{}),...(performance&&report?.performanceEvidence?{performanceEvidence:report.performanceEvidence}:{}),...(report?.runnerError?{runnerError:report.runnerError}:report?{}:{runnerError:String(result.error?.message??result.stderr??"No test report")})})
  process.exitCode=ok?0:1
}else{
  emit({error:"INVALID_COMMAND",usage:"qa-agent.mjs list | qa-agent.mjs run regression | qa-agent.mjs run browser | qa-agent.mjs run kafka | qa-agent.mjs run logs | qa-agent.mjs run performance | qa-agent.mjs run security | qa-agent.mjs run correlation [--keep]"})
  process.exitCode=2
}
