import {before,after,test} from "node:test"
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {createHash,randomBytes,randomUUID} from "node:crypto"
import {PGlite} from "@electric-sql/pglite"
import {pgcrypto} from "@electric-sql/pglite/contrib/pgcrypto"
import {openLocalDatabase} from "../scripts/local-db.mjs"
import {renderQaBootstrapSql} from "../scripts/qa-bootstrap-sql.mjs"
import {renderQaUpgradeSql} from "../scripts/qa-upgrade-sql.mjs"
import {initializeQaSchema,loadQaMigrations} from "../scripts/qa-bootstrap.mjs"
import {requireQaConfig} from "../server/qa-config.ts"
import {createLabService} from "../server/lab-service.ts"
import {createQaService} from "../server/qa-service.ts"
import {createRemoteGateway} from "../server/remote-gateway.ts"
import {Client} from "@modelcontextprotocol/sdk/client/index.js"
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js"

const adapt=pg=>({query:(sql,args)=>pg.query(sql,args),transaction:fn=>pg.transaction(tx=>fn(tx))})
const digest=value=>createHash("sha256").update(value).digest("hex")
const email="qa-team@example.test",password="SyntheticPass123",redirect="https://approved.example/callback"
let pg,db,server,origin,clientId,learner,readTokens,writeTokens
before(async()=>{
  pg=await openLocalDatabase()
  db=adapt(pg)
  let gateway
  server=createServer((req,res)=>gateway(req,res))
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve))
  origin="http://127.0.0.1:"+server.address().port
  gateway=createRemoteGateway(db,origin,[redirect],false)
})
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));if(pg)await pg.close()})
async function form(path,data,headers={}){
  return fetch(origin+path,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",...headers},body:new URLSearchParams(data),redirect:"manual"})
}
async function sign(scope){
  const verifier=randomBytes(48).toString("base64url"),challenge=createHash("sha256").update(verifier).digest("base64url"),state=randomUUID()
  const params=new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:"code",code_challenge:challenge,code_challenge_method:"S256",resource:origin+"/mcp",scope,state})
  const page=await fetch(origin+"/authorize?"+params,{redirect:"manual"})
  assert.equal(page.status,200)
  const content=await page.text(),request=content.match(/name="request" value="([a-f0-9]+)"/)?.[1],csrf=page.headers.get("set-cookie")?.split(";")[0]
  assert.ok(request&&csrf)
  const body={request,email,password,decision:"approve"}
  assert.equal((await form("/oauth/consent",body,{Origin:origin})).status,403)
  const consent=await form("/oauth/consent",body,{Origin:origin,Cookie:csrf})
  assert.equal(consent.status,303);const dest=new URL(consent.headers.get("location"))
  assert.equal(dest.origin,"https://approved.example");assert.equal(dest.searchParams.get("state"),state);assert.equal(dest.searchParams.get("iss"),new URL(origin).href)
  const code=dest.searchParams.get("code");assert.ok(code)
  const requestToken={grant_type:"authorization_code",client_id:clientId,code,code_verifier:verifier,redirect_uri:redirect,resource:origin+"/mcp"}
  assert.equal((await form("/token",{...requestToken,code_verifier:randomBytes(48).toString("base64url")})).status,400)
  assert.equal((await form("/token",{...requestToken,resource:"https://wrong.example/mcp"})).status,400)
  const result=await form("/token",requestToken)
  assert.equal(result.status,200)
  const tokens=await result.json()
  assert.equal((await form("/token",requestToken)).status,400)
  assert.equal((await form("/oauth/consent",body,{Origin:origin,Cookie:csrf})).status,403)
  return tokens
}
async function connect(token){
  const agent=new Client({name:"remote-integration",version:"1.0.0"})
  await agent.connect(new StreamableHTTPClientTransport(new URL(origin+"/mcp"),{requestInit:{headers:{Authorization:"Bearer "+token}}}))
  return agent
}
test("CLOUD-01: config fails closed on old or mismatched database; blank QA bootstrap is idempotent",async()=>{
  const env={FINTEST_ENVIRONMENT:"qa",FINTEST_QA_DATABASE_URL:"postgresql://qa:pw@qa-test.example/fintest_qa?sslmode=require",FINTEST_QA_DB_HOST:"qa-test.example",FINTEST_QA_DB_NAME:"fintest_qa",FINTEST_QA_INSTANCE_ID:randomUUID(),FINTEST_QA_ORIGIN:"https://qa.example",FINTEST_OAUTH_REDIRECT_URIS:redirect}
  assert.equal(requireQaConfig(env).database,"fintest_qa")
  assert.throws(()=>requireQaConfig({...env,DATABASE_URL:env.FINTEST_QA_DATABASE_URL}),/SEPARATE/)
  assert.throws(()=>requireQaConfig({...env,FINTEST_QA_DB_HOST:"other.example"}),/MISMATCH/)
  assert.throws(()=>requireQaConfig({...env,FINTEST_ENVIRONMENT:"production"}),/REQUIRED/)
  const fresh=new PGlite({extensions:{pgcrypto}})
  try{await fresh.waitReady;const config={instanceId:env.FINTEST_QA_INSTANCE_ID}
    assert.equal(await fresh.transaction(tx=>initializeQaSchema(tx,config)),9)
    assert.equal(await fresh.transaction(tx=>initializeQaSchema(tx,config)),9)
    await assert.rejects(fresh.transaction(tx=>initializeQaSchema(tx,{instanceId:randomUUID()})),/IDENTITY_MISMATCH/)
  }finally{await fresh.close()}
  await assert.rejects(pg.transaction(tx=>initializeQaSchema(tx,{instanceId:randomUUID()})),/IDENTITY_MISMATCH/)
})
test("CLOUD-02: native Neon settings require an independent pinned project ID",()=>{
  const env={FINTEST_ENVIRONMENT:"qa",FINTEST_QA_DATABASE_URL:"postgresql://qa:pw@qa-test.example/neondb?sslmode=require",FINTEST_QA_PGHOST:"qa-test.example",FINTEST_QA_PGDATABASE:"neondb",FINTEST_QA_NEON_PROJECT_ID:"new-project",FINTEST_QA_EXPECTED_NEON_PROJECT_ID:"new-project",FINTEST_QA_INSTANCE_ID:randomUUID(),FINTEST_QA_ORIGIN:"https://qa.example"}
  assert.equal(requireQaConfig(env).database,"neondb")
  assert.throws(()=>requireQaConfig({...env,FINTEST_QA_EXPECTED_NEON_PROJECT_ID:undefined}),/REQUIRED/)
  assert.throws(()=>requireQaConfig({...env,FINTEST_QA_NEON_PROJECT_ID:"old-project"}),/MISMATCH/)
  assert.throws(()=>requireQaConfig({...env,FINTEST_QA_PGHOST:"wrong.example"}),/MISMATCH/)
  assert.throws(()=>requireQaConfig({...env,FINTEST_QA_DB_NAME:"wrongdb"}),/MISMATCH/)
  assert.throws(()=>requireQaConfig({...env,DATABASE_URL:env.FINTEST_QA_DATABASE_URL}),/SEPARATE/)
})
test("CLOUD-03: generated dashboard SQL initializes exact migrations and refuses nonempty DB",async()=>{
  const fresh=new PGlite({extensions:{pgcrypto}})
  try{
    await fresh.waitReady
    const db=(await fresh.query("SELECT current_database() AS db")).rows[0].db,instanceId=randomUUID()
    const sql=await renderQaBootstrapSql(db,instanceId)
    await assert.rejects(fresh.exec(await renderQaBootstrapSql("wrongdb",instanceId)),/TARGET_MISMATCH/)
    await fresh.exec(sql)
    assert.equal(await fresh.transaction(tx=>initializeQaSchema(tx,{instanceId})),9)
    await assert.rejects(fresh.exec(sql),/REFUSE_NONEMPTY/)
    await assert.rejects(renderQaBootstrapSql("invalid';",instanceId),/INVALID/)
  }finally{await fresh.close()}
})
test("CLOUD-04: guarded SQL upgrade preserves existing learners and refuses wrong identity or checksum",async()=>{
  const fresh=new PGlite({extensions:{pgcrypto}})
  try{
    await fresh.waitReady;const name=(await fresh.query("SELECT current_database() AS db")).rows[0].db,instanceId=randomUUID()
    for(const migration of (await loadQaMigrations()).slice(0,8)){
      await fresh.exec(migration.content);await fresh.query("INSERT INTO schema_migrations(id,checksum) VALUES($1,$2)",[migration.id,migration.checksum])
    }
    await fresh.query("INSERT INTO qa_deployment_identity(instance_id,environment) VALUES($1,'qa')",[instanceId])
    await fresh.query("INSERT INTO users(email,password_hash,first_name,last_name) VALUES('existing@example.test','disabled','Existing','Learner')")
    await assert.rejects(fresh.exec(await renderQaUpgradeSql(name,randomUUID(),8)),/IDENTITY_MISMATCH/)
    const sql=await renderQaUpgradeSql(name,instanceId,8)
    await fresh.query("UPDATE schema_migrations SET checksum='wrong' WHERE id LIKE '0008%'")
    await assert.rejects(fresh.exec(sql),/HISTORY_MISMATCH/)
    const last=(await loadQaMigrations())[7];await fresh.query("UPDATE schema_migrations SET checksum=$1 WHERE id=$2",[last.checksum,last.id])
    await fresh.exec(sql)
    assert.equal((await fresh.query("SELECT email FROM users")).rows[0].email,"existing@example.test")
    assert.equal(await fresh.transaction(tx=>initializeQaSchema(tx,{instanceId})),9)
    await assert.rejects(fresh.exec(sql),/HISTORY_MISMATCH/)
  }finally{await fresh.close()}
})
test("INVITE-01: one-time invitation bound to synthetic email; no public registration",async()=>{
  const service=createLabService(db),code=randomBytes(32).toString("hex")
  await pg.query("INSERT INTO qa_invites(code_hash,email,expires_at) VALUES($1,$2,NOW()+INTERVAL '1 hour')",[digest(code),email])
  await assert.rejects(service.register({email,password,name:"Learner"},true),/INVITATION_REQUIRED/)
  await assert.rejects(service.register({email:"wrong@example.test",password,name:"Other",inviteCode:code},true),/INVITATION_REQUIRED/)
  learner=(await service.register({email,password,name:"Learner",inviteCode:code},true)).user
  await assert.rejects(service.register({email,password,name:"Learner",inviteCode:code},true),/INVITATION_REQUIRED/)
  assert.equal((await service.authenticate({email,password},true)).id,learner.id)
})
test("REMOTE-01: resource discovery, exact DCR redirect allowlist, PKCE and one-use consent/code",async()=>{
  const unauthorized=await fetch(origin+"/mcp",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},body:"{}"})
  assert.equal(unauthorized.status,401);assert.match(unauthorized.headers.get("www-authenticate"),/oauth-protected-resource\/mcp/)
  const md=await(await fetch(origin+"/.well-known/oauth-protected-resource/mcp")).json()
  assert.equal(md.resource,origin+"/mcp")
  const as=await(await fetch(origin+"/.well-known/oauth-authorization-server")).json()
  assert.deepEqual(as.token_endpoint_auth_methods_supported,["none"]);assert.equal(as.authorization_response_iss_parameter_supported,true);assert.equal(as.issuer,new URL(origin).href)
  const register=(uri)=>fetch(origin+"/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({redirect_uris:[uri],token_endpoint_auth_method:"none",client_name:"Integration client",grant_types:["authorization_code","refresh_token"],response_types:["code"]})})
  assert.equal((await register("https://attacker.example/callback")).status,400)
  const ok=await register(redirect);assert.equal(ok.status,201);clientId=(await ok.json()).client_id
  readTokens=await sign("qa:read")
  assert.ok(readTokens.access_token);assert.equal(readTokens.scope,"qa:read")
  const agent=await connect(readTokens.access_token)
  try{
    const tools=await agent.listTools();assert.ok(tools.tools.some(t=>t.name==="qa_workspace"))
    assert.ok(!tools.tools.some(t=>t.name==="qa_run_automated"))
    const ws=await agent.callTool({name:"qa_workspace",arguments:{}});assert.equal(ws.isError??false,false)
    const denied=await agent.callTool({name:"qa_create_requirement",arguments:{title:"No",specification:"Read only"}});assert.equal(denied.isError,true)
    const read=await agent.callTool({name:"qa_automation_list",arguments:{}});assert.equal(read.isError??false,false)
    const design=await agent.callTool({name:"qa_design_generate",arguments:{spec:{technique:"boundary",field:"n",lower:"1",upper:"5",precision:0}}})
    assert.equal(design.isError??false,false)
    assert.deepEqual(design.structuredContent.data.rows.map(r=>r.cells[0].value),["0","1","2","4","5","6"])
    const invalid=await agent.callTool({name:"qa_design_generate",arguments:{spec:{technique:"decision",conditions:["A","A"]}}})
    assert.equal(invalid.isError,true)
    const contract=await agent.callTool({name:"qa_candidate_requirements",arguments:{}});assert.equal(contract.isError??false,false);assert.ok(!JSON.stringify(contract.structuredContent).includes("BL-01"))
    const plan={schemaVersion:1,name:"Read only prohibited",revision:"candidate-v1",steps:[{input:{operation:"transfer",amount:"10",idempotencyKey:"a"},assertions:[{path:"status",operator:"eq",expected:201}]}]}
    for(const [name,args] of [["qa_suite_create",{name:"Denied",sourceRunIds:[randomUUID()]}],["qa_suite_start",{suiteId:randomUUID(),revision:"candidate-v1",executionKey:randomUUID()}],["qa_automation_start",{plan}],["qa_automation_step",{runId:randomUUID(),index:0}],["qa_automation_import",{runId:randomUUID(),caseId:randomUUID()}]])assert.equal((await agent.callTool({name,arguments:args})).isError,true)

  }finally{await agent.close()}
})
test("REMOTE-02: granted write scope modifies only its learner; revoke and refresh rotation",async()=>{
  writeTokens=await sign("qa:read qa:write")
  const agent=await connect(writeTokens.access_token)
  const other=await createLabService(db).register({email:"other-cloud@example.test",password,name:"Other"})
  const foreign=await createQaService(db).write(other.user.id,{action:"requirement.create",title:"Foreign",specification:"Private"},randomUUID())
  try{
    const foreignEdit=await agent.callTool({name:"qa_set_requirement_status",arguments:{id:foreign.id,status:"READY"}})
    assert.equal(foreignEdit.isError,true)
    const created=await agent.callTool({name:"qa_create_requirement",arguments:{title:"Agent created",specification:"Test scope"}})
    assert.equal(created.isError??false,false)
    const w=await createQaService(db).workspace(learner.id)
    assert.equal(w.requirements[0].title,"Agent created")
    assert.ok(!JSON.stringify(w).includes("Foreign"))
  }finally{await agent.close()}
  const refresh={grant_type:"refresh_token",client_id:clientId,refresh_token:writeTokens.refresh_token,resource:origin+"/mcp"}
  const rotated=await form("/token",refresh);assert.equal(rotated.status,200)
  const token=await rotated.json()
  assert.notEqual(token.refresh_token,writeTokens.refresh_token)
  assert.equal((await form("/token",refresh)).status,400)
  await assert.rejects(connect(token.access_token))
  await createQaService(db).write(learner.id,{action:"agent.revoke_all"},randomUUID())
  await assert.rejects(connect(readTokens.access_token))
})
test("REMOTE-03: deployed routes remain one gateway, and malformed origin is denied",async()=>{
  const config=JSON.parse(await (await import("node:fs/promises")).readFile(new URL("../vercel.json",import.meta.url),"utf8"))
  for(const path of ["/api/auth","/api/qa","/api/transfers","/api/reset","/api/team","/api/mentor","/api/events","/mcp","/token","/.well-known/oauth-protected-resource/mcp"])assert.ok(config.rewrites.some(r=>r.source===path&&r.destination.startsWith("/api/gateway?")))
  const r=await fetch(origin+"/mcp",{method:"POST",headers:{Origin:"https://untrusted.example","Content-Type":"application/json"},body:"{}"});assert.equal(r.status,403)
})

test("REMOTE-04: SDK discovers authorization, registers itself, uses consent and reconnects without preloaded tokens",async()=>{
  let clientInfo,tokens,verifier,url
  const state=randomUUID()
  const authProvider={
    redirectUrl:redirect,
    clientMetadata:{client_name:"SDK discovery test",redirect_uris:[redirect],token_endpoint_auth_method:"none",grant_types:["authorization_code","refresh_token"],response_types:["code"],scope:"qa:read"},
    state:()=>state,
    clientInformation:()=>clientInfo,
    saveClientInformation:value=>{clientInfo=value},
    tokens:()=>tokens,
    saveTokens:value=>{tokens=value},
    redirectToAuthorization:value=>{url=value},
    saveCodeVerifier:value=>{verifier=value},
    codeVerifier:()=>verifier,
  }
  const make=()=>new StreamableHTTPClientTransport(new URL(origin+"/mcp"),{authProvider})
  const agent=new Client({name:"discovery-client",version:"1.0.0"}),transport=make()
  try{
    await assert.rejects(agent.connect(transport),/Unauthorized/i)
    assert.ok(clientInfo?.client_id&&url&&verifier)
    assert.equal(url.searchParams.get("state"),state)
    assert.equal(url.searchParams.get("resource"),origin+"/mcp")
    assert.equal(url.searchParams.get("scope"),"qa:read qa:write")
    const page=await fetch(url,{redirect:"manual"})
    assert.equal(page.status,200)
    const html=await page.text();assert.match(html,/Read only/);assert.match(html,/Authorize read and write/)
    const request=html.match(/name="request" value="([a-f0-9]+)"/)[1]
    const consent=await form("/oauth/consent",{request,email,password,decision:"approve_read"},{Origin:origin,Cookie:page.headers.get("set-cookie").split(";")[0]})
    assert.equal(consent.status,303)
    const dest=new URL(consent.headers.get("location"))
    assert.equal(dest.searchParams.get("iss"),new URL(origin).href)
    assert.equal(dest.searchParams.get("state"),state)
    await transport.finishAuth(dest.searchParams.get("code"))
    assert.equal(tokens.scope,"qa:read")
    const connected=new Client({name:"discovery-client",version:"1.0.0"})
    try{
      await connected.connect(make())
      const result=await connected.callTool({name:"qa_run_consistency",arguments:{}})
      assert.equal(result.isError??false,false)
      assert.equal(result.structuredContent.data.status,"PASSED_WITH_SKIPS")
      const qa=createQaService(db)
      const req=await qa.write(learner.id,{action:"requirement.create",title:"Read-only review",specification:"No writes via agent"},randomUUID())
      const rel=await qa.write(learner.id,{action:"release.create",title:"Read-only review"},randomUUID())
      const readiness=await connected.callTool({name:"qa_release_readiness",arguments:{releaseId:rel.id,environment:"QA",requirementIds:[req.id]}})
      assert.equal(readiness.isError??false,false);assert.equal(readiness.structuredContent.data.decision,"BLOCKED")
      const denied=await connected.callTool({name:"qa_start_ticket",arguments:{taskKey:"INC-101"}})
      assert.equal(denied.isError,true)
    }finally{await connected.close()}
  }finally{await agent.close()}
})
test("REMOTE-05: scoped remote agent reproduces candidate defect, records evidence and submits linked bug",async()=>{
  const tokens=await sign("qa:read qa:write"),agent=await connect(tokens.access_token)
  const call=async(name,args={})=>{
    const result=await agent.callTool({name,arguments:args})
    assert.equal(result.isError??false,false,JSON.stringify(result))
    return result.structuredContent
  }
  try {
    const before=await pg.query("SELECT id,balance FROM accounts WHERE user_id=$1 ORDER BY id",[learner.id])
    assert.ok((await call("qa_list_practice")).data.tasks.some(t=>t.key==="INC-101"))
    await call("qa_start_ticket",{taskKey:"INC-101"})
    const input={taskKey:"INC-101",amount:"10.00",idempotencyKey:"remote-candidate"}
    const first=await call("qa_candidate_request",input),second=await call("qa_candidate_request",input)
    assert.equal(first.httpStatus,201);assert.equal(second.httpStatus,200);assert.notDeepEqual(first.data,second.data)
    assert.equal((await call("qa_candidate_request",{...input,amount:"11.00"})).httpStatus,409)
    const trace=(await call("qa_read_trace",{requestId:second.requestId})).data
    assert.equal(trace.evidenceStatus,"FOUND");assert.equal(trace.practice.length,3);assert.equal(trace.ledger.length,0)
    const req=(await call("qa_create_requirement",{title:"Retry candidate",specification:"Identical retry must not debit again"})).data
    const tc=(await call("qa_create_case",{requirementId:req.id,title:"Retry",steps:"Send same request twice",expected:"No additional debit",priority:"HIGH"})).data
    const run=(await call("qa_create_run",{title:"Remote agent run",environment:"QA"})).data
    const result=(await call("qa_record_result",{runId:run.id,caseId:tc.id,status:"FAILED",evidence:JSON.stringify({first:first.data,second:second.data}),requestId:second.requestId})).data
    const bug=(await call("qa_create_bug",{resultId:result.id,title:"Retry debits again",steps:"Repeat identical request",expected:"No extra debit",actual:"Candidate balance changed",severity:"HIGH"})).data
    assert.equal((await call("qa_submit_ticket",{taskKey:"INC-101",resultId:result.id,bugId:bug.id})).data.status,"SUBMITTED")
    assert.equal((await call("qa_list_practice")).data.progress.find(p=>p.task_key==="INC-101").bug_id,bug.id)
    assert.deepEqual((await pg.query("SELECT id,balance FROM accounts WHERE user_id=$1 ORDER BY id",[learner.id])).rows,before.rows)
    const other=await createLabService(db).register({email:"oauth-other@example.test",name:"Other",password})
    const otherRequest=randomUUID(),practice=(await import("../server/practice-service.ts")).createPracticeService(db)
    await practice.write(other.user.id,{action:"start",taskKey:"INC-101"},randomUUID())
    await practice.write(other.user.id,{action:"sandbox.run",taskKey:"INC-101",amount:"10",idempotencyKey:"foreign"},otherRequest)
    assert.equal((await call("qa_read_trace",{requestId:otherRequest})).data.evidenceStatus,"NOT_FOUND")
    assert.ok(!(await call("qa_list_practice")).data.calls.some(c=>c.request_id===otherRequest))
  }finally{await agent.close()}
})
test("REMOTE-06: configuration permits only explicit loopback callback ports or HTTPS, not arbitrary HTTP",()=>{
  const env={FINTEST_ENVIRONMENT:"qa",FINTEST_QA_DATABASE_URL:"postgresql://qa:pw@qa-test.example/neondb?sslmode=require",FINTEST_QA_DB_HOST:"qa-test.example",FINTEST_QA_DB_NAME:"neondb",FINTEST_QA_INSTANCE_ID:randomUUID(),FINTEST_QA_ORIGIN:"https://qa.example"}
  for(const url of ["https://chatgpt.com/connector_platform_oauth_redirect","http://127.0.0.1:53180/oauth/callback","http://localhost:53180/oauth/callback","http://[::1]:53180/oauth/callback"])assert.deepEqual(requireQaConfig({...env,FINTEST_OAUTH_REDIRECT_URIS:url}).redirects,[url])
  for(const url of ["http://localhost.evil.example:53180/callback","http://192.168.1.1:53180/callback","http://localhost/callback","https://user:pass@example.com/callback","https://example.com/callback#fragment"])assert.throws(()=>requireQaConfig({...env,FINTEST_OAUTH_REDIRECT_URIS:url}),/REDIRECT_CONFIG_INVALID/)
})
