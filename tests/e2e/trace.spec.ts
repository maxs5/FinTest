import {expect,test} from "@playwright/test"
import {randomUUID} from "node:crypto"

test("UI-08: follow an actual event to correlated trace and inspect both ledger rows",async({page})=>{
  await page.goto("/")
  await page.getByRole("button",{name:"Create account",exact:true}).first().click()
  await page.getByPlaceholder("Alex Lewis").fill("Trace browser learner")
  await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
  await page.getByPlaceholder("Practice password").fill("FakeBrowserPassword123")
  await page.locator("form").getByRole("button",{name:"Create account"}).click()
  await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
  const a=(await(await page.request.get("/api/accounts")).json()).data
  const response=await page.request.post("/api/transfers",{data:{sourceAccountId:a.accounts[0].id,destinationAccountId:a.recipients[0].id,amount:"10.00",idempotencyKey:"trace-ui"}})
  expect(response.status()).toBe(201)
  const source=response.headers()["x-request-id"]
  await page.getByRole("button",{name:"Async events",exact:true}).click()
  await page.getByRole("button",{name:"Process event",exact:true}).click()
  await expect(page.getByText("PROCESSED · attempts 1",{exact:true})).toBeVisible()
  await page.getByRole("link",{name:"Open request trace",exact:true}).click()
  await expect(page.getByRole("heading",{name:"Request trace",exact:true})).toBeVisible()
  await expect(page.getByText("Persisted system evidence found")).toBeVisible()
  await expect(page.getByLabel("Request ID",{exact:true})).toHaveValue(source)
  await expect(page.getByRole("heading",{name:/Ledger evidence 2/})).toBeVisible()
  await expect(page.getByRole("heading",{name:/Notification evidence 1/})).toBeVisible()
  await expect(page.getByText(/DEBIT · 10\.00000000 EUR/)).toBeVisible()
  await expect(page.getByText(/CREDIT · 10\.00000000 EUR/)).toBeVisible()
  await page.getByLabel("Request ID",{exact:true}).fill(randomUUID())
  await page.getByRole("button",{name:"Find trace",exact:true}).click()
  await expect(page.getByText("No owned evidence found")).toBeVisible()
})
