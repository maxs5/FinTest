import { defineConfig } from "@playwright/test"
import { createHash, randomBytes } from "node:crypto"

const ownerCode =
  process.env.FINTEST_E2E_OWNER_CODE ?? randomBytes(32).toString("hex")
process.env.FINTEST_E2E_OWNER_CODE = ownerCode

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/browser-report.json" }],
  ],
  use: {
    baseURL: "http://127.0.0.1:4174",
    viewport: { width: 1440, height: 1000 },
    browserName: "chromium",
    ...(process.env.FINTEST_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.FINTEST_CHROMIUM_PATH } }
      : {}),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command:
      "node --experimental-transform-types scripts/serve-lab.mjs --e2e-team",
    url: "http://127.0.0.1:4174/api/health",
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      LAB_PORT: "4174",
      FINTEST_E2E_OWNER_INVITE_HASH: createHash("sha256")
        .update(ownerCode)
        .digest("hex"),
    },
  },
})
