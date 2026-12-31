# Author your own automated tests

Inside FinTest select **Custom automation / Свои автотесты**. Create a scenario, choose the candidate revision, build operations and choose assertions. Compare the same plan across both revisions without reading any answer key.

- Property paths: status (actual HTTP step status), data.state.balances.EUR, data.error, arrays and length; only own properties. Use quoted JSON strings, numbers, booleans, or null. Operators eq/neq/exists/missing/gte/lte/contains do not coerce types. A missing property is not JSON null.
- Each run begins with a fresh fictional fixture. POST /api/automation starts an immutable validated plan; each sequential POST step returns the actual candidate operation status (including expected 4xx); the UI checks HTTP status and X-Request-ID against the recorded step. The server reconstructs state solely from that run's previous commands. No persistent banking/ordinary candidate mutations, arbitrary URLs, JavaScript, model API or SQL.
- The caller owns the audit-backed start and individual evidence. Read reports/history; choose Resume after a connection interruption. Duplicate/out-of-order steps are rejected. Builds may not mix within a run if host build ID changes. Limits: 8 steps, 5 assertions per step, 30 total, 60 runs per account. Recent 20 runs visible. Saved reports can be downloaded or reused as plans. Older request evidence remains in audit.
- An expected 400 can pass. Actual failure remains FAILED; missing UI execution is SKIPPED, so the complete web report is PARTIAL unless it already failed. Never label a scripted assertion automatically as manual QA verification. Use a run/step Request ID as evidence in QA Workspace.

## Real browser and HTTP tests, free local runner

Download the plan JSON. In the project checkout run:
    
    pnpm install --frozen-lockfile --ignore-scripts
    pnpm build
    pnpm exec playwright install chromium
    pnpm --silent qa:custom:ui ./fintest-automation-plan.json

The runner starts a new local disposable PGlite/HTTP server on an ephemeral loopback port, registers a synthetic learner, opens the actual candidate page in Playwright, submits each JSON request and reads the network response and rendered summary. No hosted endpoint, real credentials, or persistent workspace is used. UI paths ui.eur, ui.recipient, ui.usd, ui.card refer to actual visible label text. Output is JSON with observations, Request IDs, assertions and exit 1 for any non-pass. The CI positive-control plan runs this same CLI. Web reports run real HTTP steps but cannot check a browser's rendering; UI assertions are explicitly skipped online.

Example positive-control assertion: status eq 201, data.state.balances.EUR eq "987.66" for a new transfer of 12.34 EUR from a clean fixture. This is a contract-based test, not a known-defect list.
