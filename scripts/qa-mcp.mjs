// Official MCP SDK stdio server. Local disposable lab only; never connects to Neon.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { designSpecSchema, generateTestDesign } from "../shared/test-design.ts"
import { automationPlanMcpSchema } from "../shared/custom-automation-mcp.ts"
import { candidateRevisions } from "../shared/candidate-revisions.ts"
import { candidateRequirements,candidateOperations } from "../shared/blind-candidate-contract.ts"
import { readFile } from "node:fs/promises"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { fileURLToPath } from "node:url"
const exec=promisify(execFile)
const root=fileURLToPath(new URL("../",import.meta.url))
const port=Number(process.env.FINTEST_QA_PORT??4173)
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error("Invalid FINTEST_QA_PORT")
const base="http://127.0.0.1:"+port
let cookie="", activeRun=false, authenticating=false
const server=new McpServer({name:"fintest-qa",version:"0.3.0"})
const id=z.string().uuid(), short=z.string().trim().min(1).max(160), long=z.string().trim().min(1).max(4000)
const severity=z.enum(["LOW","MEDIUM","HIGH","CRITICAL"])
const outcomes=z.enum(["PASSED","FAILED","BLOCKED","SKIPPED"])
const optionalText=z.string().max(4000).optional()
const output=(data)=>({content:[{type:"text",text:JSON.stringify(data,null,2)}],structuredContent:data})
const tool=(name,description,inputSchema,operation,readOnly=false)=>server.registerTool(name,{description,inputSchema,annotations:{readOnlyHint:readOnly,destructiveHint:false,openWorldHint:false}},async(args)=>{
  try{return output(await operation(args))}catch(e){return {isError:true,content:[{type:"text",text:e instanceof Error?e.message:"Tool failed"}]}}
})
async function assertLab(){
  const r=await fetch(base+"/api/health",{redirect:"error",signal:AbortSignal.timeout(5000)})
  const health=await r.json()
  if(!r.ok||!["local-disposable","local-workspace"].includes(health.environment))throw new Error("Refusing target: start pnpm lab:workspace or pnpm lab:local first")
}
async function call(path,body,auth=true,acceptCandidateError=false){
  await assertLab()
  if(auth&&!cookie)throw new Error("Use qa_sign_in first with synthetic .test credentials")
  const r=await fetch(base+path,{method:body===undefined?"GET":"POST",redirect:"error",signal:AbortSignal.timeout(20000),headers:{...(body===undefined?{}:{"Content-Type":"application/json"}),...(auth&&cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})})
  const payload=await r.json()
  if(!r.ok&&!(acceptCandidateError&&([400,409].includes(r.status)&&payload.data||[400,403,404,409].includes(r.status)&&payload.data?.step?.requestId===r.headers.get("x-request-id"))))throw new Error(r.status+" "+(payload.error??"REQUEST_FAILED")+" · "+(payload.meta?.requestId??""))
  return {payload,status:r.status,session:r.headers.get("set-cookie")?.split(";")[0]}
}
const write=async(action,args)=>(await call("/api/qa",{action,...args})).payload
tool("qa_capabilities","List safe local FinTest capabilities and supported automated suites",{},async()=>({workspaceTarget:"local-only",environment:"local-disposable",base,authentication:"synthetic .test learner",suites:["regression","browser","kafka","logs","performance","security","correlation"],guardrails:["No production","No arbitrary URL, shell, SQL or secrets","Imported reports labelled as supplied evidence","Human reviews merge and deploy"]}),true)
tool("qa_read_contract","Read current OpenAPI contract from this checkout",{},async()=>({openapi:JSON.parse(await readFile(new URL("../public/openapi.json",import.meta.url),"utf8"))}),true)
tool("qa_sign_in","Register or log into an existing synthetic learner workspace. Never use real credentials.",{action:z.enum(["login","register"]),email:z.string().regex(/^[a-z0-9._+-]+@[a-z0-9.-]+\.test$/i).max(120),password:z.string().min(8).max(128),name:z.string().max(60).optional()},async(args)=>{
  if(activeRun||authenticating)throw new Error("Wait for the current agent operation")
  authenticating=true
  cookie=""
  try{
  if(args.action==="register"&&!args.name?.trim())throw new Error("Name is required for registration")
  const r=await call("/api/auth",args,false)
  if(!r.session?.startsWith("fintest_session="))throw new Error("No session cookie received")
  cookie=r.session
  return {user:r.payload.data,requestId:r.payload.meta.requestId}
  }finally{authenticating=false}
})
tool("qa_read_trace","Read real scoped request evidence by request ID, resolving worker to source. No inferred statuses.",{requestId:id},async a=>(await call("/api/trace?requestId="+encodeURIComponent(a.requestId))).payload,true)
const taskKey=z.string().regex(/^[A-Z]+-[0-9]{3}$/)
tool("qa_run_consistency","Run read-only real SQL assertions on your own current bank, no synthetic operations.",{},async()=>(await call("/api/qa-checks")).payload,true)
tool("qa_list_practice","Read actual QA practice tasks, owned progress, calls and evidence.",{},async()=>(await call("/api/practice")).payload,true)
tool("qa_start_ticket","Start a practice task for the signed-in learner.",{taskKey},async a=>(await call("/api/practice",{action:"start",...a})).payload)
tool("qa_candidate_request","Execute one isolated candidate request. Returns actual 201/200/400/409 response, ID and evidence.",{taskKey,amount:z.string().min(1).max(32),idempotencyKey:z.string().regex(/^[A-Za-z0-9_-]{1,100}$/)},async a=>{
  const r=await call("/api/practice",{action:"sandbox.run",...a},true,true)
  return {httpStatus:r.status,...r.payload}
})
tool("qa_submit_ticket","Submit real linked manual result and optional bug. Submission is not an automatic pass.",{taskKey,resultId:id,bugId:id.optional()},async a=>(await call("/api/practice",{action:"submit",...a})).payload)
tool("qa_design_generate","Generate worksheet from explicit requirements, no execution or hidden answers.",{spec:designSpecSchema},async a=>({data:generateTestDesign(a.spec)}),true)
tool("qa_candidate_requirements","Public requirements and operation templates, no defect answer key.",{},async()=>({data:{revisions:candidateRevisions,requirements:candidateRequirements,templates:candidateOperations}}),true)
tool("qa_automation_list","List owned custom automation runs.",{},async()=>(await call("/api/automation")).payload,true)
tool("qa_automation_read","Read owned actual report and stored observations.",{runId:id},async a=>(await call("/api/automation?runId="+encodeURIComponent(a.runId))).payload,true)
tool("qa_automation_start","Start immutable validated plan in an isolated fictional fixture.",{plan:automationPlanMcpSchema},async a=>(await call("/api/automation",{action:"start",...a})).payload)
tool("qa_automation_step","Execute next step via real local HTTP, record actual status and assertions. UI assertions skip.",{runId:id,index:z.number().int().min(0).max(7)},async a=>{
  const r=await call("/api/automation",{action:"step",...a},true,true)
  if(!r.payload.data?.step||r.payload.data.step.status!==r.status)throw new Error("No observed step evidence")
  return {httpStatus:r.status,...r.payload}
})
tool("qa_suite_list","List owned regression suites and batches.",{},async()=>(await call("/api/automation?view=suites")).payload,true)
tool("qa_suite_read","Read owned batch and its actual run reports.",{batchId:id},async a=>(await call("/api/automation?batchId="+encodeURIComponent(a.batchId))).payload,true)
tool("qa_suite_create","Save one to five completed own scenarios.",{name:z.string().min(1).max(80),sourceRunIds:z.array(id).min(1).max(5)},async a=>(await call("/api/automation",{action:"suite.create",...a})).payload)
tool("qa_suite_start","Reserve new isolated runs, retry same executionKey to recover; execute each run with qa_automation_step.",{suiteId:id,revision:z.enum(candidateRevisions),executionKey:id},async a=>(await call("/api/automation",{action:"suite.start",...a})).payload)
tool("qa_automation_import","Link completed own server-recorded report to case/release; status derived from evidence.",{runId:id,caseId:id,releaseId:id.optional()},a=>write("automation.import",a))
tool("qa_release_readiness","Read-only coverage and optional baseline comparison for owned requirements and one declared environment. Not deployment approval.",{releaseId:id,environment:z.enum(["LOCAL","QA","STAGE"]),requirementIds:z.array(id).min(1).max(60),baselineReleaseId:id.optional()},async a=>{
  const query=new URLSearchParams({report:"release-readiness",releaseId:a.releaseId,environment:a.environment});for(const id of a.requirementIds)query.append("requirementId",id)
  if(a.baselineReleaseId)query.set("baselineReleaseId",a.baselineReleaseId)
  return (await call("/api/qa?"+query)).payload
},true)
tool("qa_workspace","Read requirements, cases, runs, results, bugs and releases for the signed-in learner",{},async()=>(await call("/api/qa")).payload,true)
tool("qa_create_requirement","Create a draft requirement",{title:short,specification:long},a=>write("requirement.create",a))
tool("qa_set_requirement_status","Set requirement status",{id,status:z.enum(["DRAFT","READY"])},a=>write("requirement.status",a))
tool("qa_create_case","Create a traceable test case. Leave postconditions blank for read-only cases.",{requirementId:id,title:short,preconditions:optionalText,steps:long,expected:long,postconditions:optionalText,priority:severity,automationRef:z.string().max(500).optional()},a=>write("case.create",a))
tool("qa_create_release","Create a release test plan, not deployment",{title:short,notes:optionalText},a=>write("release.create",a))
tool("qa_create_run","Create a manual test run",{title:short,environment:z.enum(["LOCAL","QA","STAGE"]),releaseId:id.optional()},a=>write("run.create",a))
tool("qa_record_result","Record a manual result, including concrete evidence; no duplicate case in a run",{runId:id,caseId:id,status:outcomes,evidence:z.string().max(2000).optional(),requestId:id.optional()},a=>write("result.record",a))
tool("qa_create_bug","Create bug from a failed run result",{resultId:id,title:short,steps:long,expected:long,actual:long,severity},a=>write("bug.create",a))
tool("qa_update_bug_status","Move a defect through triage. VERIFIED requires a later PASSED result for the same case.",{id,status:z.enum(["OPEN","IN_PROGRESS","FIXED","VERIFIED"]),retestResultId:id.optional()},a=>write("bug.status",a))
tool("qa_run_automated","Run one implemented local suite and import its actual JSON evidence into the current learner workspace. Browser requires built app and Chromium. Kafka requires a running loopback broker; logs requires a local Elastic Basic stack; performance requires k6 on PATH and uses only a new disposable loopback fixture; security checks fixed synthetic permissions and sessions locally; correlation requires both local Kafka and Elastic Basic.",{suite:z.enum(["regression","browser","kafka","logs","performance","security","correlation"]),releaseId:id.optional()},async({suite,releaseId})=>{
  if(activeRun||authenticating)throw new Error("A suite or authentication is already running")
  activeRun=true
  const sessionAtStart=cookie
  try{
    await call("/api/qa")
    let stdout
    const env={PATH:process.env.PATH??"",HOME:process.env.HOME??"",TZ:"UTC",NODE_NO_WARNINGS:"1",...(process.env.PLAYWRIGHT_BROWSERS_PATH?{PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH}:{}),...(process.env.FINTEST_CHROMIUM_PATH?{FINTEST_CHROMIUM_PATH:process.env.FINTEST_CHROMIUM_PATH}:{}),...((suite==="kafka"||suite==="correlation")&&process.env.FINTEST_KAFKA_BROKER?{FINTEST_KAFKA_BROKER:process.env.FINTEST_KAFKA_BROKER}:{}),...((suite==="logs"||suite==="correlation")&&process.env.FINTEST_ELASTIC_URL?{FINTEST_ELASTIC_URL:process.env.FINTEST_ELASTIC_URL}:{}),...((suite==="logs"||suite==="correlation")&&process.env.FINTEST_KIBANA_URL?{FINTEST_KIBANA_URL:process.env.FINTEST_KIBANA_URL}:{}),...(suite==="performance"&&process.env.SystemRoot?{SystemRoot:process.env.SystemRoot}:{})}
    try{({stdout}=await exec(process.execPath,["scripts/qa-agent.mjs","run",suite],{cwd:root,env,timeout:160000,maxBuffer:4*1024*1024}))}
    catch(e){stdout=e.stdout}
    let report
    try{report=JSON.parse(stdout)}catch{throw new Error("Runner produced no valid report")}
    if(!report.checks?.length)throw new Error("No actual checks executed; no report imported")
    const sanitized={...report,checks:report.checks.map(c=>({...c,...(c.error?{error:String(c.error).slice(0,2000)}:{})}))}
    if(cookie!==sessionAtStart)throw new Error("Session changed; results not imported")
    const imported=await write("report.import",{report:sanitized,...(releaseId?{releaseId}:{})})
    return {run:imported.data,requestId:imported.meta.requestId,report:sanitized}
  }finally{activeRun=false}
})
await server.connect(new StdioServerTransport())
