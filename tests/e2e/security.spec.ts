import { test, expect } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { execFileSync } from "node:child_process"

test("UI-17: actual security report viewer, rejects malformed evidence, imports own result", async ({page})=>{
 test.setTimeout(45000)
 const report=JSON.parse(execFileSync(process.execPath,["scripts/qa-agent.mjs","run","security"],{
  encoding:"utf8",timeout:30000,env:{PATH:process.env.PATH??"",HOME:process.env.HOME??"",NODE_NO_WARNINGS:"1"}
 }))
 expect(report.summary.passed).toBe(8)
 await page.goto("/")
 await page.getByRole("button",{name:"Create account",exact:true}).first().click()
 await page.getByPlaceholder("Alex Lewis").fill("Security viewer")
 await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
 await page.getByPlaceholder("Practice password").fill("SyntheticBrowserPass123")
 await page.locator("form").getByRole("button",{name:"Create account"}).click()
 await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
 await page.getByRole("button",{name:"Automation & agents",exact:true}).click()
 const card=page.locator("#security-lab")
 await expect(card.getByRole("heading",{name:"Security QA lab"})).toBeVisible()
 const file=(value:unknown)=>({name:"security.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(value))})
 await card.getByLabel("Load local security JSON report").setInputFiles(file({...report,checks:[report.checks[0]]}))
 await expect(card.getByRole("alert")).toBeVisible()
 await card.getByLabel("Load local security JSON report").setInputFiles(file(report))
 await expect(card.getByText("Supplied report · not independently verified")).toBeVisible()
 await expect(card.getByText("PASSED · 8/8")).toBeVisible()
 await card.locator("summary").first().click()
 const evidence=JSON.parse(report.checks[0].evidence)
 await expect(card.getByText(`Request ID: ${evidence.requests[0].requestId}`)).toBeVisible()
 await card.getByRole("link",{name:"Import report into QA workspace"}).click()
 await page.getByLabel("Report file").setInputFiles(file(report))
 await page.getByRole("button",{name:"Import report"}).click()
 await expect(page.getByText("Imported security report",{exact:true})).toBeVisible()
 const workspace=(await (await page.request.get("/api/qa")).json()).data
 expect(workspace.runs.find((r:{runner_run_id:string})=>r.runner_run_id===report.runId).source).toBe("IMPORTED")
})
