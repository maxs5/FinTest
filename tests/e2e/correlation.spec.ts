import { test, expect } from "@playwright/test"
import { randomUUID } from "node:crypto"

test("UI-19: correlation viewer validates supplied source scope and displays real-shaped Kafka metadata",async({page})=>{
 await page.goto("/")
 await page.getByRole("button",{name:"Create account",exact:true}).first().click()
 await page.getByPlaceholder("Alex Lewis").fill("Correlation UI student")
 await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
 await page.getByPlaceholder("Practice password").fill("SyntheticBrowserPass123")
 await page.locator("form").getByRole("button",{name:"Create account"}).click()
 await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
 await page.getByRole("button",{name:"Automation & agents",exact:true}).click()
 const card=page.locator("#correlation-lab")
 const sourceRequestId=randomUUID(),workerRequestId=randomUUID(),brokerRunId=randomUUID(),index="fintest-qa-logs-"+randomUUID()
 const correlation={
  sourceRequestId,workerRequestId,brokerRunId,index,documentCount:4,dataView:{title:index,discoverUrl:"http://127.0.0.1:15601/app/discover"},
  sample:["http","audit","consumer","kafka"].map(component=>({component,action:"UI_CONTROL",sourceRequestId,requestId:workerRequestId,...(component==="kafka"?{topic:"fintest-qa-"+brokerRunId+".outbox",partition:0,offset:"9",committedOffset:"10",phase:"redrive"}:{})}))
 }
 const control={suite:"correlation",environment:"local-disposable-pglite",status:"passed",correlationEvidence:{correlation}}
 const file=(value:unknown)=>({name:"correlation.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(value))})
 await card.getByLabel("Load local correlation JSON report").setInputFiles(file({...control,correlationEvidence:{correlation:{...correlation,sourceRequestId:randomUUID()}}}))
 await expect(card.getByRole("alert")).toBeVisible()
 await card.getByLabel("Load local correlation JSON report").setInputFiles(file(control))
 await expect(card.getByText("Supplied report · not independently verified")).toBeVisible()
 await expect(card.getByText(/partition 0 · offset 9 → 10/)).toBeVisible()
 await expect(card.getByText(`sourceRequestId : "${sourceRequestId}"`,{exact:true})).toBeVisible()
})
