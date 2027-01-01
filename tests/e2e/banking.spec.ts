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
  ).toBe("99880.00000000")
  expect(
    data.accounts.find((a: { currency: string }) => a.currency === "USD")
      .balance,
  ).toBe("108.90000000")
  await page.getByRole("button", { name: "Async events", exact: true }).click()
  await expect(
    page.getByRole("heading", { name: "Async events lab" }),
  ).toBeVisible()
  const event = (
    await (await page.request.get("/api/events")).json()
  ).data.events.find(
    (e: { event_type: string }) => e.event_type === "EXCHANGE_COMPLETED",
  )
  const card = page
    .locator("div")
    .filter({ has: page.getByText("EXCHANGE_COMPLETED", { exact: true }) })
    .filter({
      has: page.getByRole("button", { name: "Process event", exact: true }),
    })
    .last()
  await card.getByRole("button", { name: "Simulate failure" }).click()
  await expect(
    page.getByText("SIMULATED_CONSUMER_FAILURE", { exact: true }),
  ).toBeVisible()
  await card.getByRole("button", { name: "Process event" }).click()
  await expect(
    page.getByText("PROCESSED · attempts 2", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("EXCHANGE COMPLETED", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Audit logs", exact: true }).click()
  await page
    .getByLabel("Request or source correlation ID")
    .fill(event.source_request_id)
  await page.getByRole("button", { name: "Filter logs" }).click()
  await expect(page.getByText(/EVENT_PROCESSED ·/)).toBeVisible()
  await expect(page.getByText(/PAYMENT_COMPLETED ·/)).toHaveCount(0)
})

test("UI-02: create linked requirement, case, run, failed result and defect", async ({
  page,
}) => {
  await page.goto("/")
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .first()
    .click()
  await page.getByPlaceholder("Alex Lewis").fill("QA browser learner")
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
  await page.getByRole("button", { name: "Requirements", exact: true }).click()
  await page.getByLabel("Requirement title").fill("Card restriction")
  await page.getByLabel("Specification").fill("Frozen card cannot pay")
  await page.getByRole("button", { name: "Create requirement" }).click()
  await expect(
    page.getByRole("heading", { name: "Card restriction" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Test cases", exact: true }).click()
  await page
    .getByRole("combobox", { name: "Requirement", exact: true })
    .selectOption({ label: "Card restriction" })
  await page.getByLabel("Case title").fill("Frozen card payment")
  await page
    .getByLabel("Steps", { exact: true })
    .fill("Freeze card and submit payment")
  await page
    .getByLabel("Expected result", { exact: true })
    .fill("409 CARD_NOT_ACTIVE")
  await page.getByRole("combobox", { name: "Priority" }).selectOption("HIGH")
  await page.getByRole("button", { name: "Create test case" }).click()
  await expect(
    page.getByRole("heading", { name: "Frozen card payment" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Test runs", exact: true }).click()
  await page.getByLabel("Run title").fill("Manual smoke")
  await page
    .getByRole("combobox", { name: "Environment (manual declaration)" })
    .selectOption("LOCAL")
  await page.getByRole("button", { name: "Create manual run" }).click()
  await expect(
    page.getByRole("heading", { name: "Manual smoke" }),
  ).toBeVisible()
  await page
    .getByRole("combobox", { name: "Manual run", exact: true })
    .selectOption({ label: "Manual smoke" })
  await page
    .getByRole("combobox", { name: "Test case", exact: true })
    .selectOption({ label: "Frozen card payment" })
  await page
    .getByRole("combobox", { name: "Actual outcome" })
    .selectOption("FAILED")
  await page
    .getByLabel("Observed evidence (required except skipped)")
    .fill("Observed 201 in simulated manual exercise")
  await page.getByRole("button", { name: "Record manual result" }).click()
  await expect(
    page.locator("span").filter({ hasText: /^FAILED$/ }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Bugs", exact: true }).click()
  await page
    .getByRole("combobox", { name: "Failed result", exact: true })
    .selectOption({ label: "Frozen card payment" })
  await page.getByLabel("Defect title").fill("Frozen card accepted")
  await page.getByLabel("Reproduction steps").fill("Freeze then pay")
  await page.getByLabel("Expected", { exact: true }).fill("409")
  await page.getByLabel("Actual", { exact: true }).fill("201")
  await page.getByRole("combobox", { name: "Severity" }).selectOption("HIGH")
  await page
    .getByRole("button", { name: "Create defect from failed result" })
    .click()
  await expect(
    page.getByRole("heading", { name: "Frozen card accepted" }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole("heading", { name: "Frozen card accepted" }),
  ).toBeVisible()
  const w = await (await page.request.get("/api/qa")).json()
  expect(w.data.bugs[0].result_id).toBe(w.data.results[0].id)
  expect(w.data.results[0].case_id).toBe(w.data.cases[0].id)
  expect(w.data.cases[0].requirement_id).toBe(w.data.requirements[0].id)
  const initial = (await (await page.request.get("/api/accounts")).json()).data
  const transfer = await page.request.post("/api/transfers", {
    data: {
      sourceAccountId: initial.accounts[0].id,
      destinationAccountId: initial.recipients[0].id,
      amount: "15.00",
      idempotencyKey: randomUUID(),
    },
  })
  expect(transfer.status()).toBe(201)
  await page.getByRole("button", { name: "Overview", exact: true }).click()
  await expect(
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Training account" }) })
      .getByText("EUR 99985.00", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Reset bank data" }).click()
  await expect(
    page.getByRole("button", { name: "Confirm bank reset" }),
  ).toBeDisabled()
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Training account" }) })
      .getByText("EUR 99985.00", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Reset bank data" }).click()
  await page.getByLabel("Type RESET to confirm").fill("RESET")
  await page.getByRole("button", { name: "Confirm bank reset" }).click()
  await expect(
    page.getByText("Training bank reset. QA documentation preserved."),
  ).toBeVisible()
  await expect(
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Training account" }) })
      .getByText("EUR 100000.00", { exact: true }),
  ).toBeVisible()
  const restored = (await (await page.request.get("/api/accounts")).json()).data
  expect(restored.accounts[0].id).not.toBe(initial.accounts[0].id)
  await page.getByRole("button", { name: "Bugs", exact: true }).click()
  await expect(
    page.getByRole("heading", { name: "Frozen card accepted" }),
  ).toBeVisible()
})
