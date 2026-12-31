import { expect, test, type Page } from "@playwright/test"

async function register(page: Page, email: string, code: string, name: string) {
  await page.goto("/")
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .first()
    .click()
  await page.getByPlaceholder("Alex Lewis").fill(name)
  await page.getByPlaceholder("alex@example.test").fill(email)
  await page
    .getByPlaceholder("Practice password")
    .fill("SyntheticTeamBrowser123")
  await page.getByLabel("Invitation code (required on hosted QA)").fill(code)
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click()
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
}
async function invite(page: Page, email: string, role: "MENTOR" | "LEARNER") {
  await page.getByLabel("Practice email", { exact: true }).fill(email)
  await page.getByLabel("Role", { exact: true }).selectOption(role)
  await page.getByRole("button", { name: "Create invite" }).click()
  const receipt = page
    .locator("div")
    .filter({
      has: page.getByText("Invitation code (shown once)", { exact: true }),
    })
    .filter({ has: page.locator("code") })
    .last()
  await expect(receipt).toBeVisible()
  const code = (await receipt.locator("code").textContent()) ?? ""
  expect(code).toMatch(/^[a-f0-9]{64}$/)
  await page.getByRole("button", { name: "Hide code" }).click()
  return code
}
test("UI-03: owner invites and assigns mentor, learner receives scoped feedback", async ({
  page,
  browser,
}) => {
  const ownerCode = process.env.FINTEST_E2E_OWNER_CODE
  expect(ownerCode).toBeTruthy()
  await register(
    page,
    "browser-owner@example.test",
    ownerCode!,
    "Browser owner",
  )
  await page
    .getByRole("button", { name: "Team administration", exact: true })
    .click()
  await expect(
    page.getByRole("heading", { name: "Team administration" }),
  ).toBeVisible()
  const mentorCode = await invite(page, "browser-mentor@example.test", "MENTOR")
  const learnerCode = await invite(
    page,
    "browser-learner@example.test",
    "LEARNER",
  )
  const mentorContext = await browser.newContext()
  const learnerContext = await browser.newContext()
  try {
    const mentor = await mentorContext.newPage(),
      learner = await learnerContext.newPage()
    await register(
      mentor,
      "browser-mentor@example.test",
      mentorCode,
      "Browser mentor",
    )
    await register(
      learner,
      "browser-learner@example.test",
      learnerCode,
      "Browser learner",
    )
    await expect(
      mentor.getByRole("button", { name: "Team administration", exact: true }),
    ).toHaveCount(0)
    await learner
      .getByRole("button", { name: "Requirements", exact: true })
      .click()
    await learner.getByLabel("Requirement title").fill("Mentor review scenario")
    await learner.getByLabel("Specification").fill("Review boundary behavior")
    await learner.getByRole("button", { name: "Create requirement" }).click()
    await expect(
      learner.getByRole("heading", { name: "Mentor review scenario" }),
    ).toBeVisible()
    // Owner can practise blind: even an ADMIN cannot retrieve the mentor answer key.
    await page.getByRole("button",{name:"Release candidate lab",exact:true}).click()
    await expect(page.getByRole("heading",{name:"Release candidate lab"})).toBeVisible()
    await expect(page.getByRole("heading",{name:"Mentor answer key"})).toHaveCount(0)
    expect((await page.request.get("/api/candidate?view=catalog")).status()).toBe(403)
    await mentor.getByRole("button",{name:"Release candidate lab",exact:true}).click()
    await expect(mentor.getByRole("button",{name:"Reveal answer key"})).toBeVisible()
    await expect(mentor.getByText("25 known defects")).toHaveCount(0)
    await mentor.getByRole("button",{name:"Reveal answer key"}).click()
    await expect(mentor.getByText("25 known defects")).toBeVisible()
    await mentor.getByRole("button",{name:"Hide answer key"}).click()
    await expect(mentor.getByText("25 known defects")).toHaveCount(0)
    await page.getByRole("button",{name:"Team administration",exact:true}).click()
    await page.getByRole("button", { name: "Refresh", exact: true }).click()
    await page
      .getByLabel("Mentor", { exact: true })
      .selectOption({ label: "Browser mentor (browser-mentor@example.test)" })
    await page
      .getByLabel("Learner", { exact: true })
      .selectOption({ label: "Browser learner (browser-learner@example.test)" })
    await page.getByRole("button", { name: "Assign mentor" }).click()
    await expect(
      page.getByText("Browser mentor → Browser learner"),
    ).toBeVisible()
    await mentor
      .getByRole("button", { name: "Mentor workspace", exact: true })
      .click()
    await mentor
      .getByLabel("Assigned learner")
      .selectOption({ label: "Browser learner (browser-learner@example.test)" })
    await expect(
      mentor.locator("summary").filter({ hasText: "Mentor review scenario" }),
    ).toBeVisible()
    await mentor
      .getByLabel("QA artifact")
      .selectOption({ label: "Mentor review scenario" })
    await mentor
      .getByLabel("Comment", { exact: true })
      .fill("Add a boundary example")
    await mentor.getByRole("button", { name: "Post comment" }).click()
    await expect(
      mentor.getByText("Add a boundary example", { exact: true }),
    ).toBeVisible()
    await learner
      .getByRole("button", { name: "Mentor feedback", exact: true })
      .click()
    await expect(
      learner.getByText("Add a boundary example", { exact: true }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Remove assignment" }).click()
    await expect(
      page.getByText("Browser mentor → Browser learner"),
    ).toHaveCount(0)
    await mentor.getByRole("button", { name: "Refresh assignments" }).click()
    await expect(mentor.getByText("No learner assigned.")).toBeVisible()
    await learner.reload()
    await expect(
      learner.getByText("Add a boundary example", { exact: true }),
    ).toBeVisible()
  } finally {
    await mentorContext.close()
    await learnerContext.close()
  }
})
