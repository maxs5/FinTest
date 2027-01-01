// Actual HTTP security checks against locally scoped synthetic accounts only.
import {randomUUID} from "node:crypto"
import {assertLocalSecurity,openSecurityFixture} from "./security/fixture.mjs"

const startedAt=new Date().toISOString(),runId=randomUUID(),checks=[]
let lab,runnerError
function require(condition,message){if(!condition)throw Error(message)}
async function check(name,fn){
  lab.observe()
  const start=performance.now()
  let status="passed",error
  try{await fn()}catch(e){status="failed";error=e instanceof Error && /^(Unexpected HTTP|Request ID mismatch|Expected )/.test(e.message)?e.message:"Security check failed"}
  const requests=lab.observe()
  checks.push({name,status,durationMs:Math.round(performance.now()-start),...(error?{error}:{}),evidence:JSON.stringify({requests,assertion:status==="passed"?"Passed":"Failed"})})
}
try{
  assertLocalSecurity(process.env,process.argv.slice(2))
  lab=await openSecurityFixture()
  const {owner,alice,bob,mentor,spoof,request}=lab
  const own=await request("accounts",{cookie:alice.cookie,expected:200})
  const other=await request("accounts",{cookie:bob.cookie,expected:200})
  const initialBank=await lab.bank()
  const req=await request("qa",{cookie:alice.cookie,body:{action:"requirement.create",title:"Synthetic private requirement",specification:"Only the assigned mentor may view"},expected:200})
  await check("SEC-01: anonymous access denied, own access allowed",async()=>{
    await request("accounts",{expected:401})
    const a=await request("accounts",{cookie:alice.cookie,expected:200})
    require(a.data.accounts.length===1 && a.data.accounts[0].id===own.data.accounts[0].id,"Expected exactly one owned account")
    require(alice.cookiePolicy,"Expected HttpOnly and SameSite=Strict session cookie")
  })
  await check("SEC-02: account lists isolated and foreign transfer rejected",async()=>{
    const a=await request("accounts",{cookie:alice.cookie,expected:200})
    require(!a.data.accounts.some(x=>x.id===other.data.accounts[0].id),"Expected no foreign account")
    await request("transfers",{cookie:alice.cookie,body:{sourceAccountId:other.data.accounts[0].id,destinationAccountId:own.data.recipients[0].id,amount:"1.00",idempotencyKey:randomUUID()},expected:404})
    require(await lab.bank()===initialBank,"Expected unchanged bank state")
  })
  await check("SEC-03: origin mismatch rejected before writes",async()=>{
    await request("transfers",{cookie:alice.cookie,foreignOrigin:true,body:{sourceAccountId:own.data.accounts[0].id,destinationAccountId:own.data.recipients[0].id,amount:"1.00",idempotencyKey:randomUUID()},expected:403})
    require(await lab.bank()===initialBank,"Expected unchanged bank state")
  })
  await check("SEC-04: learner role cannot administer team",async()=>{
    const role=await request("auth",{cookie:spoof.cookie,expected:200})
    require(role.data.role==="LEARNER","Expected server-controlled learner role")
    await request("team",{cookie:spoof.cookie,expected:403})
    await request("team",{cookie:owner.cookie,expected:200})
  })
  await check("SEC-05: mentor scope follows assignment and revocation",async()=>{
    const input={learnerId:alice.data.id}
    const assignment={mentorId:mentor.data.id,...input}
    await request("mentor",{cookie:mentor.cookie,body:{action:"workspace.read",...input},expected:404})
    await request("team",{cookie:owner.cookie,body:{action:"mentor.assign",...assignment},expected:200})
    const view=await request("mentor",{cookie:mentor.cookie,body:{action:"workspace.read",...input},expected:200})
    require(view.data.workspace.requirements.some(x=>x.id===req.data.id),"Expected assigned QA item visible")
    await request("mentor",{cookie:mentor.cookie,body:{action:"workspace.read",learnerId:bob.data.id},expected:404})
    await request("team",{cookie:owner.cookie,body:{action:"mentor.unassign",...assignment},expected:200})
    await request("mentor",{cookie:mentor.cookie,body:{action:"workspace.read",...input},expected:404})
  })
  await check("SEC-06: foreign QA write denied and artifact unchanged",async()=>{
    const before=await request("qa",{cookie:alice.cookie,expected:200})
    await request("qa",{cookie:bob.cookie,body:{action:"requirement.status",id:req.data.id,status:"READY"},expected:404})
    const after=await request("qa",{cookie:alice.cookie,expected:200})
    require(JSON.stringify(before.data.requirements)===JSON.stringify(after.data.requirements),"Expected unchanged QA requirements")
  })
  await check("SEC-07: expired session denied, other session still valid",async()=>{
    await lab.expire(bob.cookie)
    await request("accounts",{cookie:bob.cookie,expected:401})
    await request("accounts",{cookie:alice.cookie,expected:200})
  })
  await check("SEC-08: logout revokes session on server",async()=>{
    await request("auth",{cookie:alice.cookie,method:"DELETE",expected:200})
    await request("accounts",{cookie:alice.cookie,expected:401})
    await request("accounts",{cookie:owner.cookie,expected:200})
    require(await lab.bank()===initialBank,"Expected unchanged bank state")
  })
}catch(e){runnerError=e.message==="Security lab requires a fresh local disposable database and no target arguments"?e.message:"Disposable security fixture could not complete"}
finally{if(lab)await lab.close()}
const passed=checks.filter(c=>c.status==="passed").length
const status=!runnerError&&checks.length===8&&passed===8?"passed":"failed"
process.stdout.write(JSON.stringify({runId,suite:"security",environment:"local-disposable-pglite",startedAt,finishedAt:new Date().toISOString(),status,checks,summary:{total:checks.length,passed,failed:checks.length-passed,skipped:0},...(runnerError?{runnerError}:{})},null,2)+"\n")
process.exitCode=status==="passed"?0:1
