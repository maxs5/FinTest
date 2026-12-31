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
  const bank=(await(await page.request.get("/api/candidate")).json()).data
  expect(bank.state.balances.EUR).toBe("1000.00")
})
