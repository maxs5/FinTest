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

## Provider-neutral MCP workflow

A permitted agent may use the public candidate requirements (qa_candidate_requirements), create its own requirements and test case, start an immutable plan (qa_automation_start), call qa_automation_step sequentially, read reports (qa_automation_read and qa_automation_list), and link a complete report to a case/release (qa_automation_import). It can create a bug from a FAILED linked result; a human can review release readiness and verification. No model API runs here. A specific personal AI client still requires separate consent.

Remote MCP needs qa:write for create/execute/import, qa:read for list/read/public requirements. Remote invocations run the identical validated server engine and explicitly record MCP transport and candidate-equivalent status; they are not separate HTTP candidate calls. Local stdio tools use actual loopback HTTP and record HTTP transport. Legacy automation events were created only via HTTP; when old transport metadata is absent the read labels this historical route HTTP. UI-only assertions remain SKIPPED online. Never expose the mentor answer key to an agent.

The QA attachment (web or MCP) reads the owned immutable stored report, maps PASSED→PASSED, FAILED→FAILED and PARTIAL→BLOCKED, and creates one linked imported QA result; incomplete, foreign or changed mappings are rejected. Exact duplicate imports replay idempotently. It is server-recorded evidence, not a client-supplied report or manual result. Verification of a bug tied to a custom report requires a fresh completed all-PASSED report on a strictly newer revision, identical step/assertion plan, after FIXED, and matching trusted import hash, in a different run for the same case. External supplied report passes cannot verify a bug. Manual candidate retest remains available through its own workflow.

## Regression suites

In Custom automation, open Regression suites, name the suite and select 1–5 previously completed own scenarios (including FAILED or PARTIAL). Save the immutable copies, then select one candidate revision and run the suite. Each plan receives a new run and clean fixture. Completed reports are not edited. The service reserves all run slots atomically (same lifetime quota of 60), so insufficient quota does not create a partial batch. Up to 12 saved suites; no automatic recurrent jobs or hosted browser execution.

The batch is saved before executing any step. Its execution key identifies the batch; each constituent has a distinct logical run ID, not a separately observed network start request. Per-step Request IDs identify actual requests. Each step is still a real HTTP request from the browser, with verified status and Request ID. If interrupted, reopen the suite report from history and resume only unfinished plans. If the start response was lost, the same execution key retrieves the existing batch without consuming quota again; it cannot be reused for a different suite/revision. If a new deployment changes the build, old pending runs remain uncompleted and cannot be silently continued on the new build. Start a new batch explicitly.

Aggregate status stays IN_PROGRESS while any plan is incomplete; after completion FAILED if any plan failed, otherwise PARTIAL if any browser-only assertion was skipped, otherwise PASSED. Download the aggregate JSON or open individual reports to link to cases and release through the existing evidence workflow. No automatic release approval.

MCP: qa_suite_list/read (qa:read), qa_suite_create/start (qa:write). Start requires suiteId, revision and a client-generated UUID executionKey. Execute each returned run in sequence using qa_automation_step, then qa_suite_read; remote records MCP transport, local real HTTP. No hidden answers, cross-user records, arbitrary code or model calls. REST: GET /api/automation?view=suites or ?batchId=UUID; POST actions suite.create and suite.start.
