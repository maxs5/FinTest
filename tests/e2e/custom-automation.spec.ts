import {expect,test} from "@playwright/test"
import {randomUUID} from "node:crypto"
import {readFile} from "node:fs/promises"
test("UI-12: learner authors actual HTTP automation, compares versions and opens durable report",async({page})=>{
  await page.goto("/")
  await page.getByRole("button",{name:"Create account",exact:true}).first().click()
  await page.getByPlaceholder("Alex Lewis").fill("Automation learner")
  await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
  await page.getByPlaceholder("Practice password").fill("SyntheticBrowserPassword123")
  await page.locator("form").getByRole("button",{name:"Create account"}).click()
  await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
  await page.getByRole("button",{name:"Custom automation",exact:true}).click()
  await expect(page.getByRole("heading",{name:"Custom automation"})).toBeVisible()
  await page.getByLabel("Scenario name").fill("Own API scenario")
  await page.getByRole("button",{name:"Add assertion",exact:true}).click()
  await page.getByLabel("Expected JSON value 1.2").fill('"987.66"')
  await page.getByRole("button",{name:"Run on both versions",exact:true}).click()
  await expect(page.getByRole("heading",{name:"Version comparison"})).toBeVisible()
  const history=(await(await page.request.get("/api/automation")).json()).data
  expect(history.runs.length).toBe(2)
  expect(history.runs.every((r:{summary:{status:string}})=>r.summary.status==="PASSED")).toBe(true)
  const report=(await(await page.request.get("/api/automation?runId="+history.runs[0].id)).json()).data
  expect(report.steps[0].status).toBe(201)
  expect(report.steps[0].assertions.every((a:{outcome:string})=>a.outcome==="PASSED")).toBe(true)
  await page.reload()
  await expect(page.getByText("Own API scenario · candidate-v2",{exact:false})).toBeVisible()
  const qa=async(action:string,fields:Record<string,unknown>)=>{
    const r=await page.request.post("/api/qa",{data:{action,...fields}})
    expect(r.status()).toBe(200)
    return (await r.json()).data
  }
  const requirement=await qa("requirement.create",{title:"Automation linkage",specification:"Validate authored case"})
  const tc=await qa("case.create",{requirementId:requirement.id,title:"Link report",steps:"Execute scenario",expected:"Contract",priority:"HIGH"})
  await page.getByRole("button",{name:"Open report",exact:true}).first().click()
  await page.getByLabel("Automation test case",{exact:true}).selectOption(tc.id)
  await page.getByRole("button",{name:"Attach report",exact:true}).click()
  await expect(page.getByText("Evidence attached: PASSED",{exact:false})).toBeVisible()
  const qaSnapshot=(await(await page.request.get("/api/qa")).json()).data
  expect(qaSnapshot.results.some((r:{case_id:string;status:string})=>r.case_id===tc.id&&r.status==="PASSED")).toBe(true)
  const bank=(await(await page.request.get("/api/candidate")).json()).data
  expect(bank.state.balances.EUR).toBe("1000.00")
})

test("UI-13: save and rerun a regression suite, reopen its actual aggregate report",async({page})=>{
  await page.goto("/")
  await page.getByRole("button",{name:"Create account",exact:true}).first().click()
  await page.getByPlaceholder("Alex Lewis").fill("Suite learner")
  await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
  await page.getByPlaceholder("Practice password").fill("SyntheticBrowserPassword123")
  await page.locator("form").getByRole("button",{name:"Create account"}).click()
  await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
  const auto=async(data:Record<string,unknown>)=>await page.request.post("/api/automation",{data})
  for(const name of ["Smoke transfer","Smoke another transfer"]){
    const start=await auto({action:"start",plan:{schemaVersion:1,name,revision:"candidate-v1",steps:[{input:{operation:"transfer",amount:"12.34",idempotencyKey:"suite-smoke"},assertions:[{path:"status",operator:"eq",expected:201}]}]}})
    expect(start.status()).toBe(201)
    expect((await auto({action:"step",runId:(await start.json()).data.id,index:0})).status()).toBe(201)
  }
  await page.getByRole("button",{name:"Custom automation",exact:true}).click()
  await page.getByRole("button",{name:"Open suites",exact:true}).click()
  await page.getByLabel("Suite name").fill("My regression")
  await page.getByRole("checkbox",{name:"Smoke transfer · candidate-v1 · PASSED",exact:true}).check()
  await page.getByRole("checkbox",{name:"Smoke another transfer · candidate-v1 · PASSED",exact:true}).check()
  await page.getByRole("button",{name:"Save suite",exact:true}).click()
  await expect(page.getByRole("heading",{name:"My regression",exact:true})).toBeVisible()
  await page.getByLabel("Suite revision").selectOption("candidate-v2")
  await page.getByRole("button",{name:"Run suite · 2",exact:true}).click()
  await expect(page.getByText("Passed 2/2",{exact:true})).toBeVisible()
  await page.reload()
  await page.getByRole("button",{name:"Open suites",exact:true}).click()
  await page.getByRole("button",{name:"Open suite report",exact:true}).click()
  await expect(page.getByText("Passed 2/2",{exact:true})).toBeVisible()
  const downloaded=page.waitForEvent("download")
  await page.getByRole("button",{name:"Download suite report",exact:true}).click()
  const file=await downloaded
  expect(file.suggestedFilename()).toBe("fintest-regression-suite-report.json")
  const exported=JSON.parse(await readFile((await file.path())!,"utf8"))
  expect(exported.summary.passed).toBe(2)
  const listing=(await(await page.request.get("/api/automation?view=suites")).json()).data
  const batch=(await(await page.request.get("/api/automation?batchId="+listing.batches[0].id)).json()).data
  expect(batch.summary.status).toBe("PASSED")
  expect(batch.runs.every((r:{plan:{revision:string}})=>r.plan.revision==="candidate-v2")).toBe(true)
})
