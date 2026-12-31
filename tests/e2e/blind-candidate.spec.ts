import {expect,test} from "@playwright/test"
import {randomUUID} from "node:crypto"

test("UI-11: blind candidate actual UI/API discrepancy, evidence and reset remain isolated",async({page})=>{
  await page.goto("/")
  await page.getByRole("button",{name:"Create account",exact:true}).first().click()
  await page.getByPlaceholder("Alex Lewis").fill("Blind candidate browser learner")
  await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
  await page.getByPlaceholder("Practice password").fill("FakeBrowserPassword123")
  await page.locator("form").getByRole("button",{name:"Create account"}).click()
  await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
  await page.getByRole("button",{name:"Release candidate lab",exact:true}).click()
  await expect(page.getByRole("heading",{name:"Release candidate lab"})).toBeVisible()
  await expect(page.getByLabel("EUR balance",{exact:true})).toHaveText("EUR 1000.00")
  await expect(page.getByRole("heading",{name:"Mentor answer key"})).toHaveCount(0)
  expect((await page.request.get("/api/candidate?view=catalog")).status()).toBe(403)
  await page.getByRole("button",{name:"Send candidate request"}).click()
  await expect(page.getByLabel("EUR balance",{exact:true})).toHaveText("EUR 987.66")
  const first=(await(await page.request.get("/api/candidate")).json()).data
  expect(first.state.balances.recipientEUR).toBe("12.34")
  // Candidate-only UI regression is intentional, not a weakening of the real bank.
  await expect(page.getByLabel("Recipient balance",{exact:true})).toHaveText("EUR 12.00")
  await page.getByLabel("Request JSON").fill(JSON.stringify({operation:"card.state",frozen:true}))
  await page.getByRole("button",{name:"Send candidate request"}).click()
  await expect(page.getByText(/HTTP 200 · card.state/)).toBeVisible()
  const second=(await(await page.request.get("/api/candidate")).json()).data
  expect(second.state.card.frozen).toBe(true)
  await expect(page.getByLabel("Card status",{exact:true})).toHaveText("Active")
  await page.reload()
  await expect(page.getByLabel("EUR balance",{exact:true})).toHaveText("EUR 987.66")
  await page.getByRole("button",{name:"Reset candidate",exact:true}).click()
  await page.getByRole("button",{name:"Confirm candidate reset"}).click()
  await expect(page.getByLabel("EUR balance",{exact:true})).toHaveText("EUR 1000.00")
  await expect(page.getByText(/HTTP 201 · transfer/)).toBeVisible()
  const accounts=(await(await page.request.get("/api/accounts")).json()).data.accounts
  expect(Number(accounts[0].balance)).toBe(1000)
})
