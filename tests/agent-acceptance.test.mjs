// External MCP SDK client: end-to-end acceptance of a disposable QA workflow.
// No model, cloud DB, real credentials or pre-issued access token.
import { before, after, test } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { randomUUID } from "node:crypto"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { openLocalDatabase } from "../scripts/local-db.mjs"
import { makeHandler } from "../server/http.ts"
import { createRemoteGateway } from "../server/remote-gateway.ts"

const exec = promisify(execFile)
const email = "acceptance-" + randomUUID() + "@example.test"
const password = "Synthetic" + randomUUID()
const redirect = "https://acceptance.example/callback"
const automationRef = "PAY-02: replay, conflict, foreign card and decimal boundaries"
let pg, server, origin, ownerCookie, otherCookie, agent, report, release, controlCase, candidateCase, imported, bug, manualResult, requestId, initialAccounts

async function rest(path, { body, cookie, expected = 200 } = {}) {
  const response = await fetch(origin + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    redirect: "error", signal: AbortSignal.timeout(10000),
  })
  assert.equal(response.status, expected, path)
  return { data: (await response.json()).data, cookie: response.headers.get("set-cookie")?.split(";")[0] }
}
async function call(name, args = {}) {
  const result = await agent.callTool({ name, arguments: args })
  assert.equal(result.isError ?? false, false, JSON.stringify(result.content))
  assert.ok(result.structuredContent)
  return result.structuredContent
}
async function denied(name, args) {
  const response = await agent.callTool({ name, arguments: args })
  assert.equal(response.isError, true, name)
}

before(async () => {
  if (process.env.VERCEL || process.env.FINTEST_ENVIRONMENT) throw Error("Run acceptance only in a disposable local environment")
  pg = await openLocalDatabase()
  const db = { query: (sql, args) => pg.query(sql, args), transaction: fn => pg.transaction(tx => fn(tx)) }
  const handlers = new Map(["auth", "qa", "accounts"].map(name => ["/api/" + name, makeHandler(name, db, false, true)]))
  let gateway
  server = createServer((req, res) => {
    const handler = handlers.get(new URL(req.url, "http://127.0.0.1").pathname)
    if (handler) void handler(req, res)
    else gateway(req, res)
  })
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve) })
  origin = "http://127.0.0.1:" + server.address().port
  gateway = createRemoteGateway(db, origin, [redirect], false)
  ownerCookie = (await rest("/api/auth", { body: { action: "register", email, password, name: "Acceptance learner" }, expected: 201 })).cookie
  otherCookie = (await rest("/api/auth", { body: { action: "register", email: "other-" + randomUUID() + "@example.test", password, name: "Other learner" }, expected: 201 })).cookie
  initialAccounts = (await rest("/api/accounts", { cookie: ownerCookie })).data.accounts
})
after(async () => {
  try { await agent?.close() } finally {
    try { if (server?.listening) await new Promise(resolve => server.close(resolve)) } finally { await pg?.close() }
  }
})

test("AGENT-01: external SDK discovers DCR, negotiates PKCE and explicit write consent", async () => {
  let clientInfo, tokens, verifier, authorization
  const state = randomUUID()
  const provider = {
    redirectUrl: redirect,
    clientMetadata: { client_name: "FinTest external acceptance client", redirect_uris: [redirect], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], scope: "qa:read qa:write" },
    state: () => state,
    clientInformation: () => clientInfo, saveClientInformation: value => { clientInfo = value },
    tokens: () => tokens, saveTokens: value => { tokens = value },
    redirectToAuthorization: value => { authorization = value },
    saveCodeVerifier: value => { verifier = value }, codeVerifier: () => verifier,
  }
  const make = () => new StreamableHTTPClientTransport(new URL(origin + "/mcp"), { authProvider: provider })
  const initial = new Client({ name: "acceptance-client", version: "1.0.0" }), transport = make()
  try {
    await assert.rejects(initial.connect(transport), /Unauthorized/i)
    assert.ok(clientInfo?.client_id && authorization && verifier)
    assert.equal(authorization.origin, origin)
    assert.equal(authorization.searchParams.get("state"), state)
    assert.equal(authorization.searchParams.get("scope"), "qa:read qa:write")
    assert.equal(authorization.searchParams.get("resource"), origin + "/mcp")
    const page = await fetch(authorization, { redirect: "error" })
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.match(html, /Authorize read and write/)
    assert.match(html, /Read only/)
    const request = html.match(/name="request" value="([a-f0-9]+)"/)?.[1]
    const csrf = page.headers.get("set-cookie")?.split(";")[0]
    assert.ok(request && csrf)
    // Explicit synthetic consent; a real account's user must do this interactively.
    const consent = await fetch(origin + "/oauth/consent", { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: origin, Cookie: csrf }, body: new URLSearchParams({ request, email, password, decision: "approve" }) })
    assert.equal(consent.status, 303)
    const next = new URL(consent.headers.get("location"))
    assert.equal(next.origin + next.pathname, redirect)
    assert.equal(next.searchParams.get("state"), state)
    assert.equal(next.searchParams.get("iss"), new URL(origin).href)
    await transport.finishAuth(next.searchParams.get("code"))
    assert.equal(tokens.scope, "qa:read qa:write")
    agent = new Client({ name: "acceptance-client", version: "1.0.0" })
    await agent.connect(make())
    const names = (await agent.listTools()).tools.map(t => t.name)
    assert.ok(names.includes("qa_import_report") && names.includes("qa_candidate_request"))
    assert.ok(!names.includes("qa_run_automated") && !names.includes("qa_sign_in"))
  } finally { await initial.close() }
})

test("AGENT-02: external client designs linked requirement, release and distinct control/candidate cases", async () => {
  assert.ok((await call("qa_read_contract")).openapi.paths["/api/qa"])
  assert.ok((await call("qa_list_practice")).data.tasks.some(t => t.key === "INC-101"))
  const req = (await call("qa_create_requirement", { title: "Payment idempotency", specification: "An identical request retries without a second debit." })).data
  await call("qa_set_requirement_status", { id: req.id, status: "READY" })
  release = (await call("qa_create_release", { title: "Acceptance: payment candidate and control", notes: "Separate candidate from reference bank; record actual outcomes." })).data
  const common = { requirementId: req.id, steps: "Send identical payment twice with a single idempotency key", expected: "Only one debit", priority: "HIGH", postconditions: "Disposable fixture is destroyed" }
  controlCase = (await call("qa_create_case", { ...common, title: "Reference bank automated control", automationRef })).data
  candidateCase = (await call("qa_create_case", { ...common, title: "INC-101 candidate reproduction" })).data
  assert.notEqual(controlCase.id, candidateCase.id)
})

test("AGENT-03: execute actual local regression and import linked evidence into remote MCP release", { timeout: 180000 }, async () => {
  const { stdout } = await exec(process.execPath, ["scripts/qa-agent.mjs", "run", "regression"], { timeout: 160000, maxBuffer: 4 * 1024 * 1024, env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", TZ: "UTC", NODE_NO_WARNINGS: "1" } })
  report = JSON.parse(stdout)
  assert.equal(report.status, "passed")
  assert.ok(report.summary.total > 0)
  assert.equal(report.summary.total, report.summary.passed)
  assert.equal(report.checks.find(c => c.name === automationRef)?.status, "passed")
  const supplied = { runId: report.runId, suite: report.suite, environment: report.environment, checks: report.checks }
  imported = (await call("qa_import_report", { report: supplied, releaseId: release.id })).data
  assert.equal(imported.source, "IMPORTED")
  const replay = (await call("qa_import_report", { report: supplied, releaseId: release.id })).data
  assert.equal(replay.id, imported.id)
  assert.equal(replay.replayed, true)
  const changed = { ...supplied, checks: supplied.checks.map((c, i) => i === 0 ? { ...c, status: "failed" } : c) }
  await denied("qa_import_report", { report: changed, releaseId: release.id })
  const ws = (await call("qa_workspace")).data
  const results = ws.results.filter(r => r.run_id === imported.id)
  assert.equal(results.length, report.summary.total)
  assert.equal(results.find(r => r.title === automationRef).case_id, controlCase.id)
  assert.ok(!results.some(r => r.case_id === candidateCase.id))
})

test("AGENT-04: real candidate replay yields failed evidence, a linked open defect and submission", async () => {
  await call("qa_start_ticket", { taskKey: "INC-101" })
  const input = { taskKey: "INC-101", amount: "10.00", idempotencyKey: "acceptance-repeat" }
  const first = await call("qa_candidate_request", input), retry = await call("qa_candidate_request", input)
  assert.equal(first.httpStatus, 201)
  assert.equal(retry.httpStatus, 200)
  assert.equal(first.data.balance, "990.00")
  assert.equal(retry.data.balance, "980.00")
  requestId = retry.requestId
  const trace = (await call("qa_read_trace", { requestId })).data
  assert.equal(trace.evidenceStatus, "FOUND")
  assert.ok(trace.practice.some(r => r.request_id === requestId))
  const run = (await call("qa_create_run", { title: "Candidate reproduction", environment: "QA", releaseId: release.id })).data
  manualResult = (await call("qa_record_result", { runId: run.id, caseId: candidateCase.id, status: "FAILED", requestId, evidence: JSON.stringify({ first: first.data, retry: retry.data, statuses: [first.httpStatus, retry.httpStatus] }) })).data
  bug = (await call("qa_create_bug", { resultId: manualResult.id, title: "Candidate debits twice on identical replay", steps: "Send the same key and 10.00 twice", expected: first.data.balance, actual: retry.data.balance, severity: "HIGH" })).data
  assert.equal(bug.status, "OPEN")
  assert.equal((await call("qa_submit_ticket", { taskKey: "INC-101", resultId: manualResult.id, bugId: bug.id })).data.status, "SUBMITTED")
  // The reference bank's passing check is not a fix for the deliberately broken candidate.
  await denied("qa_update_bug_status", { id: bug.id, status: "VERIFIED", retestResultId: manualResult.id })
})

test("AGENT-05: actual UI REST read sees agent work, another learner cannot see or modify it", async () => {
  const ws = (await rest("/api/qa", { cookie: ownerCookie })).data
  assert.equal(ws.runs.find(r => r.id === imported.id).release_id, release.id)
  assert.equal(ws.results.find(r => r.id === manualResult.id).request_id, requestId)
  assert.equal(ws.bugs.find(b => b.id === bug.id).status, "OPEN")
  const scope = { releaseId: release.id, environment: "QA", requirementIds: [candidateCase.requirement_id] }
  const report = (await call("qa_release_readiness", scope)).data
  assert.equal(report.decision, "BLOCKED")
  assert.equal(report.summary.counts.FAILED, 1)
  assert.equal(report.summary.counts.NOT_RUN, 1)
  const query = new URLSearchParams({ report: "release-readiness", releaseId: scope.releaseId, environment: scope.environment, requirementId: scope.requirementIds[0] })
  const viaUi = (await rest("/api/qa?" + query, { cookie: ownerCookie })).data
  assert.deepEqual(viaUi.matrix, report.matrix)
  assert.equal(viaUi.decision, report.decision)
  assert.equal((await rest("/api/qa?" + query, { cookie: otherCookie, expected: 404 })).data, undefined)

  const other = (await rest("/api/qa", { cookie: otherCookie })).data
  assert.equal(other.cases.length, 0)
  assert.equal(other.bugs.length, 0)
  await rest("/api/qa", { cookie: otherCookie, body: { action: "bug.status", id: bug.id, status: "IN_PROGRESS" }, expected: 404 })
  assert.deepEqual((await rest("/api/accounts", { cookie: ownerCookie })).data.accounts, initialAccounts)
})

test("AGENT-06: learner revokes external access in UI REST API and SDK can no longer read", async () => {
  const revoked = await rest("/api/qa", { cookie: ownerCookie, body: { action: "agent.revoke_all" } })
  assert.ok(revoked.data.revoked > 0)
  const result = await agent.callTool({ name: "qa_workspace", arguments: {} }).catch(() => null)
  assert.ok(result === null || result.isError === true, "Revoked client must not receive workspace")
})
