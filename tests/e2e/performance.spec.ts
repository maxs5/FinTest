import { test,expect } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"

test("UI-16: supplied performance report viewer and workspace import; no remote run button",async({page})=>{
 await page.goto("/")
 await page.getByRole("button",{name:"Create account",exact:true}).first().click()
 await page.getByPlaceholder("Alex Lewis").fill("Performance viewer")
 await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
 await page.getByPlaceholder("Practice password").fill("SyntheticBrowserPass123")
 await page.locator("form").getByRole("button",{name:"Create account"}).click()
 await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
 await page.getByRole("button",{name:"Automation & agents",exact:true}).click()
 const card=page.locator("#performance-lab")
 await expect(card.getByRole("heading",{name:"Performance lab · k6"})).toBeVisible()
 // Deliberate supplied UI control fixture, not a measured load result.
 const control={
  runId:randomUUID(),suite:"performance",environment:"local-disposable-pglite",status:"passed",
  checks:[{name:"PERF UI control",status:"passed",evidence:JSON.stringify({p95Ms:42})}],
  performanceEvidence:{engine:"grafana-k6",version:"UI CONTROL FIXTURE",profile:{name:"smoke",vus:1,iterations:5,expectedRequests:10},metrics:{requests:10,iterations:5,rps:20,p95Ms:42,p99Ms:50,httpErrorRate:0,checkRate:1,accountsP95Ms:41,ledgerP95Ms:43},observedChecks:[]}
 }
 const fixture=process.env.FINTEST_PERFORMANCE_REPORT?JSON.parse(await readFile(process.env.FINTEST_PERFORMANCE_REPORT,"utf8")):control
 const file={name:"report.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(fixture))}
 await card.getByLabel("Load local k6 JSON report").setInputFiles(file)
 await expect(card.getByText("Supplied report · not independently verified")).toBeVisible()
 await expect(card.getByText(fixture.performanceEvidence.metrics.p95Ms.toFixed(2),{exact:true})).toBeVisible()
 await card.getByRole("link",{name:"Import report into QA workspace"}).click()
 await page.getByLabel("Report file").setInputFiles(file)
 await page.getByRole("button",{name:"Import report"}).click()
 await expect(page.getByText("Imported performance report",{exact:true})).toBeVisible()
 const workspace=(await (await page.request.get("/api/qa")).json()).data
 expect(workspace.runs.find((r:{runner_run_id:string})=>r.runner_run_id===fixture.runId).source).toBe("IMPORTED")
})
