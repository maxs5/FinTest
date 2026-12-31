// Always executes through real local UI/HTTP in a disposable PGlite fixture.
import {spawn} from "node:child_process"
import {readFile} from "node:fs/promises"
import {randomUUID} from "node:crypto"
import {chromium,expect} from "@playwright/test"
import {parseAutomationPlan,evaluateAssertions,summarizeAutomation} from "../shared/custom-automation.ts"

const [file,...rest]=process.argv.slice(2)
if(!file||rest.length||process.env.VERCEL||process.env.FINTEST_ENVIRONMENT){
  console.error("Usage: pnpm qa:custom:ui <plan.json> (local disposable only)")
  process.exit(2)
}
let child,browser,plan,steps=[]
async function localServer(){
  return new Promise((resolve,reject)=>{
    child=spawn(process.execPath,["--experimental-transform-types","scripts/serve-lab.mjs"],{env:{PATH:process.env.PATH??"",HOME:process.env.HOME??"",TZ:"UTC",LAB_PORT:"0"},stdio:["ignore","pipe","pipe"]})
    const timer=setTimeout(()=>reject(Error("Local fixture did not start; run pnpm build first")),30000)
    child.stdout.on("data",chunk=>{
      const match=String(chunk).match(/FinTest local-disposable: (http:\/\/127\.0\.0\.1:\d+)/)
      if(match){clearTimeout(timer);resolve(match[1])}
    })
    child.stderr.on("data",()=>{})
    child.once("error",e=>{clearTimeout(timer);reject(e)})
    child.once("exit",()=>{clearTimeout(timer);reject(Error("Local fixture exited"))})
  })
}
try {
  plan=parseAutomationPlan(JSON.parse(await readFile(file,"utf8")))
  const base=await localServer()
  browser=await chromium.launch({headless:true,...(process.env.FINTEST_CHROMIUM_PATH?{executablePath:process.env.FINTEST_CHROMIUM_PATH}:{})})
  const page=await browser.newPage()
  await page.goto(base)
  await page.getByRole("button",{name:"Create account",exact:true}).first().click()
  await page.getByPlaceholder("Alex Lewis").fill("Automation fixture")
  await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
  await page.getByPlaceholder("Practice password").fill("SyntheticPassword"+randomUUID())
  await page.locator("form").getByRole("button",{name:"Create account"}).click()
  await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
  await page.goto(base+"/#/candidate?revision="+plan.revision)
  await expect(page.getByRole("heading",{name:"Release candidate lab"})).toBeVisible()
  const send=page.getByRole("button",{name:"Send candidate request",exact:true})
  await expect(send).toBeEnabled()
  for(const [index,step] of plan.steps.entries()){
    await page.getByLabel("Request JSON").fill(JSON.stringify(step.input))
    const matched=(r,method)=>new URL(r.url()).pathname==="/api/candidate"&&r.request().method()===method
    const received=page.waitForResponse(r=>matched(r,"POST"))
    const refreshed=page.waitForResponse(r=>matched(r,"GET"))
    await send.click()
    const response=await received, json=await response.json()
    await refreshed
    await expect(send).toBeEnabled()
    const observed={status:response.status(),data:json.data??{error:json.error},ui:{
      eur:await page.getByLabel("EUR balance",{exact:true}).innerText(),
      recipient:await page.getByLabel("Recipient balance",{exact:true}).innerText(),
      usd:await page.getByLabel("USD balance",{exact:true}).innerText(),
      card:await page.getByLabel("Card status",{exact:true}).innerText(),
    }}
    steps.push({index,requestId:json.meta?.requestId,observation:observed,assertions:evaluateAssertions(step.assertions,observed)})
  }
  const summary=summarizeAutomation(steps,plan.steps.length)
  console.log(JSON.stringify({transport:"LOCAL_PLAYWRIGHT",environment:"local-disposable",plan,steps,summary},null,2))
  process.exitCode=summary.status==="PASSED"?0:1
}catch(e){
  console.log(JSON.stringify({transport:"LOCAL_PLAYWRIGHT",environment:"local-disposable",status:"FAILED",error:e instanceof Error?e.message:String(e),steps},null,2))
  process.exitCode=1
}finally{
  if(browser)await browser.close()
  if(child&&!child.killed&&child.exitCode===null){
    const done=new Promise(r=>child.once("exit",r))
    child.kill("SIGTERM")
    await Promise.race([done,new Promise(r=>setTimeout(r,3000))])
    if(child.exitCode===null)child.kill("SIGKILL")
  }
}
