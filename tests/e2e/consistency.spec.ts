import {expect,test} from "@playwright/test"
import {randomUUID} from "node:crypto"

test("UI-09: run actual read-only bank checks and distinguish skipped data",async({page})=>{
 await page.goto("/")
 await page.getByRole("button",{name:"Create account",exact:true}).first().click()
 await page.getByPlaceholder("Alex Lewis").fill("Checks browser learner")
 await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
 await page.getByPlaceholder("Practice password").fill("FakeBrowserPassword123")
 await page.locator("form").getByRole("button",{name:"Create account"}).click()
 await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
 await page.getByRole("button",{name:"Automation & agents",exact:true}).click()
 await expect(page.getByRole("heading",{name:"Bank consistency checks"})).toBeVisible()
 await expect(page.getByText("Remote connection is not configured on this origin. Local MCP remains available.")).toBeVisible()
 await expect(page.getByRole("button",{name:"Copy MCP URL"})).toHaveCount(0)
 await page.getByRole("button",{name:"Run consistency checks"}).click()
 await expect(page.getByText("ACCOUNT-LEDGER · PASSED")).toBeVisible()
 await expect(page.getByText("PAYMENT-LEDGER · SKIPPED")).toBeVisible()
 const a=(await(await page.request.get("/api/accounts")).json()).data
 const response=await page.request.post("/api/transfers",{data:{sourceAccountId:a.accounts[0].id,destinationAccountId:a.recipients[0].id,amount:"10.00",idempotencyKey:"checks-ui"}})
 expect(response.status()).toBe(201)
 await page.getByRole("button",{name:"Run consistency checks"}).click()
 await expect(page.getByText("TRANSFER-LEDGER · PASSED")).toBeVisible()
 await expect(page.getByText("EVENT-DELIVERY · PASSED")).toBeVisible()
 const download=page.waitForEvent("download")
 await page.getByRole("button",{name:"Download evidence JSON"}).click()
 expect((await download).suggestedFilename()).toMatch(/^consistency-.*\.json$/)
})
