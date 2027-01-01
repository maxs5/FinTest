import { test, expect } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"

test("UI-19: user guide contains bilingual instructions, navigates to live tools and exports the complete guide", async ({page}) => {
  await page.goto("/")
  await expect(page.getByRole("button",{name:"FinTest user guide"})).toHaveCount(0)
  await page.getByRole("button",{name:"Create account",exact:true}).first().click()
  await page.getByPlaceholder("Alex Lewis").fill("Guide learner")
  await page.getByPlaceholder("alex@example.test").fill(randomUUID()+"@example.test")
  await page.getByPlaceholder("Practice password").fill("SyntheticBrowserPass123")
  await page.locator("form").getByRole("button",{name:"Create account"}).click()
  await expect(page.getByRole("heading",{name:"Overview"})).toBeVisible()
  await page.getByRole("button",{name:"FinTest user guide",exact:true}).click()
  await expect(page.getByRole("heading",{name:"FinTest user guide"})).toBeVisible()
  await page.getByRole("button",{name:/Actual Kafka and Kibana/}).click()
  await expect(page.getByText(/sourceRequestId/)).toBeVisible()
  await page.getByRole("button",{name:"Русский",exact:true}).click()
  await expect(page.getByRole("heading",{name:"Настоящие Kafka и Kibana на компьютере"})).toBeVisible()
  const downloadPromise=page.waitForEvent("download")
  await page.getByRole("button",{name:"Скачать полную инструкцию"}).click()
  const download=await downloadPromise
  expect(download.suggestedFilename()).toBe("FinTest-user-guide-ru.md")
  const text=await readFile(await download.path(),"utf8")
  for(const phrase of ["Postman","SQL","Kibana","MCP","Счета, переводы","Поиск скрытых багов"]) expect(text).toContain(phrase)
  await page.getByRole("button",{name:"English",exact:true}).click()
  await page.getByRole("button",{name:/API, Swagger, Postman and DevTools/}).click()
  const link=page.getByRole("link",{name:"Download Postman collection"})
  expect((await page.request.get((await link.getAttribute("href"))!)).status()).toBe(200)
  await page.locator("main").getByRole("button",{name:"API playground",exact:true}).click()
  await expect(page.getByRole("heading",{name:"API playground",exact:true})).toBeVisible()
})
