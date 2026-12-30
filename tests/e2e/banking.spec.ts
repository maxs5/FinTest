import { expect, test } from "@playwright/test"
import { randomUUID } from "node:crypto"

test("UI-01: registration, freeze, payment replay and FX persist", async ({
  page,
}) => {
  await page.goto("/")
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .first()
    .click()
  await page.getByPlaceholder("Alex Lewis").fill("Browser learner")
  await page
    .getByPlaceholder("alex@example.test")
    .fill(randomUUID() + "@example.test")
  await page
    .getByPlaceholder("Practice password")
    .fill("FakeBrowserPassword123")
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click()
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
  await page.getByRole("button", { name: "Cards", exact: true }).click()
  await page.getByRole("button", { name: "Create virtual card" }).click()
  await expect(page.getByText(/Virtual ••••/)).toBeVisible()
  await page.getByRole("button", { name: "Freeze", exact: true }).click()
  await expect(page.getByText("FROZEN", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Payments", exact: true }).click()
  await page.getByRole("button", { name: "Make payment" }).click()
  await expect(page.getByRole("alert")).toContainText("CARD_NOT_ACTIVE")
  await page.getByRole("button", { name: "Cards", exact: true }).click()
  await page.getByRole("button", { name: "Unfreeze" }).click()
  await expect(page.getByText("ACTIVE", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Payments", exact: true }).click()
  await page.getByRole("button", { name: "Make payment" }).click()
  await expect(
    page.getByText("COMPLETED · EUR 10.00", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Retry same payment" }).click()
  await expect(page.getByText(/replay: no second debit/)).toBeVisible()
  const payments = await (await page.request.get("/api/payments")).json()
  expect(payments.data).toHaveLength(1)

  await page
    .getByRole("button", { name: "Automation & agents", exact: true })
    .click()
  await page.getByRole("button", { name: "Arm once" }).click()
  await expect(page.getByText("Mode: PAYMENT_RESPONSE_LOST")).toBeVisible()
  await page.getByRole("button", { name: "Payments", exact: true }).click()
  await page.getByRole("button", { name: "Make payment" }).click()
  await expect(page.getByRole("alert")).toContainText("SIMULATED_RESPONSE_LOST")
  await page.getByRole("button", { name: "Retry same payment" }).click()
  await expect(page.getByText(/replay: no second debit/)).toBeVisible()
  await page.getByRole("button", { name: "Exchange", exact: true }).click()
  await page
    .locator("form")
    .getByRole("button", { name: "Exchange", exact: true })
    .click()
  await expect(page.getByText(/Received USD 108.90/)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/EUR 100.00 → USD 108.90/)).toBeVisible()
  const { data } = await (await page.request.get("/api/accounts")).json()
  expect(
    data.accounts.find((a: { currency: string }) => a.currency === "EUR")
      .balance,
  ).toBe("880.00000000")
  expect(
    data.accounts.find((a: { currency: string }) => a.currency === "USD")
      .balance,
  ).toBe("108.90000000")
})
