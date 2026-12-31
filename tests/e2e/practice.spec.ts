import { expect, test } from "@playwright/test"
import { randomUUID } from "node:crypto"

test("UI-04: practice ticket start, real candidate discrepancy, persisted evidence and submission", async ({page}) => {
  await page.goto("/")
  await page.getByRole("button",{name:"Create account",exact:true}).first().click()
  await page.getByPlaceholder("Alex Lewis").fill("Practice browser learner")
  await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
  await page.getByPlaceholder("Practice password").fill("FakeBrowserPassword123")
  await page.locator("form").getByRole("button",{name:"Create account"}).click()
  await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
  await page.getByRole("button",{name:"Practice backlog",exact:true}).click()
  await expect(page.getByRole("heading",{name:"Practice backlog"})).toBeVisible()
  await page.getByRole("button",{name:/INC-101/}).click()
  await page.getByRole("button",{name:"Start ticket"}).click()
  await expect(page.getByText("EUR 1000.00",{exact:true})).toBeVisible()
  await page.getByRole("button",{name:"Send candidate request"}).click()
  await expect(page.getByText("EUR 990.00",{exact:true})).toBeVisible()
  await page.getByRole("button",{name:"Send candidate request"}).click()
  await expect(page.getByText("EUR 980.00",{exact:true})).toBeVisible()
  await expect(page.getByText(/HTTP 200 · 10.00 EUR/)).toBeVisible()
  const data=(await(await page.request.get("/api/practice")).json()).data
  const requestId=data.calls.find((c:{http_status:number})=>c.http_status===200).request_id
  const qa=async(action:string,fields:Record<string,unknown>)=>{
    const r=await page.request.post("/api/qa",{data:{action,...fields}})
    expect(r.status()).toBe(200)
    return (await r.json()).data
  }
  const requirement=await qa("requirement.create",{title:"Retry contract",specification:"One debit"})
  const tc=await qa("case.create",{requirementId:requirement.id,title:"Candidate retry",steps:"Send twice",expected:"Single debit",priority:"HIGH"})
  const run=await qa("run.create",{title:"Practice run",environment:"LOCAL"})
  const result=await qa("result.record",{runId:run.id,caseId:tc.id,status:"FAILED",evidence:"Observed two debits",requestId})
  const bug=await qa("bug.create",{resultId:result.id,title:"Duplicate debit",steps:"Send twice",expected:"One debit",actual:"Two debits",severity:"HIGH"})
  await page.reload()
  await page.getByRole("button",{name:/INC-101/}).click()
  await expect(page.getByText("EUR 980.00",{exact:true})).toBeVisible()
  await page.getByLabel("Practice result").selectOption(result.id)
  await page.getByLabel("Practice bug").selectOption(bug.id)
  await page.getByRole("button",{name:"Submit ticket"}).click()
  await expect(page.getByText("Submitted for review. This is not an automatic pass.")).toBeVisible()
  await expect(page.getByRole("button",{name:"Send candidate request"})).toHaveCount(0)
})
