import {expect,test} from "@playwright/test"
import {randomUUID} from "node:crypto"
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
