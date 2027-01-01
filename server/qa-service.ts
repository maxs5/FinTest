import { createHash } from "node:crypto"
import {
  readCustomAutomationRun,
  serverAutomationHash,
} from "./custom-automation-service.ts"
import { validateAutomationRetest } from "./automation-retest.ts"
import { requireCandidateRetest } from "./candidate-retest.ts"
import {
  LabError,
  type Database,
  type Queryable,
  type Row,
} from "./lab-service.ts"

const fail = (status: number, code: string): never => {
  throw new LabError(status, code)
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function id(v: unknown): string {
  if (typeof v !== "string" || !uuid.test(v)) return fail(400, "INVALID_ID")
  return v
}
function maybeId(v: unknown) {
  return v === undefined || v === null || v === "" ? null : id(v)
}
function str(v: unknown, max: number, optional = false): string {
  if (v === undefined && optional) return ""
  if (typeof v !== "string" || v.length > max || (!optional && !v.trim()))
    return fail(400, "INVALID_INPUT")
  return v.trim()
}
function choice(v: unknown, values: string[]): string {
  if (typeof v !== "string" || !values.includes(v))
    return fail(400, "INVALID_VALUE")
  return v
}
function record(v: unknown): Row {
  if (!v || typeof v !== "object" || Array.isArray(v))
    return fail(400, "INVALID_REPORT")
  return v as Row
}
const severity = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
const outcomes = ["PASSED", "FAILED", "BLOCKED", "SKIPPED"]
const tables = [
  "qa_requirements",
  "qa_cases",
  "qa_releases",
  "qa_runs",
  "qa_results",
  "qa_bugs",
] as const
type Table = typeof tables[number]
async function own(tx: Queryable, table: Table, user: string, item: string) {
  const { rows } = await tx.query(
    "SELECT * FROM " + table + " WHERE id=$1 AND user_id=$2",
    [item, user],
  )
  if (!rows.length) return fail(404, "QA_RECORD_NOT_FOUND")
  return rows[0]
}
async function limit(tx: Queryable, table: Table, user: string, max = 60) {
  const { rows } = await tx.query<{ n: number }>(
    "SELECT count(*)::int n FROM " + table + " WHERE user_id=$1",
    [user],
  )
  if (rows[0].n >= max) fail(409, "QA_WORKSPACE_LIMIT")
}
async function capResults(tx: Queryable, user: string, additional: number) {
  const { rows } = await tx.query<{ n: number }>(
    "SELECT count(*)::int n FROM qa_results WHERE user_id=$1",
    [user],
  )
  if (rows[0].n + additional > 800) fail(409, "QA_WORKSPACE_LIMIT")
}
async function insert(tx: Queryable, table: Table, values: Row) {
  const keys = Object.keys(values)
  const { rows } = await tx.query(
    "INSERT INTO " +
      table +
      "(" +
      keys.join(",") +
      ") VALUES(" +
      keys.map((_, i) => "$" + (i + 1)).join(",") +
      ") RETURNING *",
    Object.values(values),
  )
  return rows[0]
}
async function update(
  tx: Queryable,
  table: Table,
  user: string,
  item: string,
  values: Row,
) {
  const keys = Object.keys(values)
  const { rows } = await tx.query(
    "UPDATE " +
      table +
      " SET " +
      keys.map((key, i) => key + "=$" + (i + 3)).join(",") +
      " WHERE user_id=$1 AND id=$2 RETURNING *",
    [user, item, ...Object.values(values)],
  )
  if (!rows.length) fail(404, "QA_RECORD_NOT_FOUND")
  return rows[0]
}
export async function readQaWorkspace(tx: Queryable, user: string) {
  await tx.query("SELECT id FROM users WHERE id=$1 FOR SHARE", [user])
  const results = []
  for (const table of tables) {
    results.push(
      await tx.query(
        "SELECT * FROM " +
          table +
          " WHERE user_id=$1 ORDER BY created_at DESC,id",
        [user],
      ),
    )
  }
  return {
    requirements: results[0].rows,
    cases: results[1].rows,
    releases: results[2].rows,
    runs: results[3].rows,
    results: results[4].rows,
    bugs: results[5].rows,
  }
}
export function createQaService(db: Database) {
  async function workspace(user: string) {
    return db.transaction((tx) => readQaWorkspace(tx, user))
  }
  async function write(user: string, body: Row, requestId: string) {
    try {
      return await db.transaction(async (tx) => {
        await tx.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [user])
        let row: Row
        const action = choice(body.action, [
          "requirement.create",
          "requirement.status",
          "case.create",
          "release.create",
          "run.create",
          "result.record",
          "bug.create",
          "bug.status",
          "report.import",
          "automation.import",
          "agent.revoke_all",
        ])
        switch (action) {
          case "requirement.create": {
            await limit(tx, "qa_requirements", user)
            row = await insert(tx, "qa_requirements", {
              user_id: user,
              title: str(body.title, 160),
              specification: str(body.specification, 4000),
            })
            break
          }
          case "requirement.status": {
            row = await update(tx, "qa_requirements", user, id(body.id), {
              status: choice(body.status, ["DRAFT", "READY"]),
            })
            break
          }
          case "case.create": {
            const requirement = id(body.requirementId)
            await own(tx, "qa_requirements", user, requirement)
            await limit(tx, "qa_cases", user)
            row = await insert(tx, "qa_cases", {
              user_id: user,
              requirement_id: requirement,
              title: str(body.title, 160),
              preconditions: str(body.preconditions, 4000, true),
              steps: str(body.steps, 4000),
              expected: str(body.expected, 4000),
              postconditions: str(body.postconditions, 4000, true),
              priority: choice(body.priority, severity),
              automation_ref: str(body.automationRef, 500, true) || null,
            })
            break
          }
          case "release.create": {
            await limit(tx, "qa_releases", user)
            row = await insert(tx, "qa_releases", {
              user_id: user,
              title: str(body.title, 160),
              notes: str(body.notes, 4000, true),
            })
            break
          }
          case "run.create": {
            await limit(tx, "qa_runs", user)
            const release = maybeId(body.releaseId)
            if (release) await own(tx, "qa_releases", user, release)
            row = await insert(tx, "qa_runs", {
              user_id: user,
              release_id: release,
              title: str(body.title, 160),
              environment: choice(body.environment, ["LOCAL", "QA", "STAGE"]),
              source: "MANUAL",
            })
            break
          }
          case "result.record": {
            const run = await own(tx, "qa_runs", user, id(body.runId)),
              test = await own(tx, "qa_cases", user, id(body.caseId))
            if (run.source !== "MANUAL") fail(409, "IMPORTED_RUN_IMMUTABLE")
            await capResults(tx, user, 1)
            const status = choice(body.status, outcomes)
            row = await insert(tx, "qa_results", {
              user_id: user,
              run_id: run.id,
              case_id: test.id,
              title: test.title,
              status,
              evidence: str(body.evidence, 2000, status === "SKIPPED"),
              request_id: maybeId(body.requestId),
            })
            break
          }
          case "bug.create": {
            const result = await own(tx, "qa_results", user, id(body.resultId))
            if (result.status !== "FAILED") fail(409, "FAILED_RESULT_REQUIRED")
            await limit(tx, "qa_bugs", user)
            row = await insert(tx, "qa_bugs", {
              user_id: user,
              result_id: result.id,
              title: str(body.title, 160),
              steps: str(body.steps, 4000),
              expected: str(body.expected, 4000),
              actual: str(body.actual, 4000),
              severity: choice(body.severity, severity),
            })
            break
          }
          case "bug.status": {
            const bug = await own(tx, "qa_bugs", user, id(body.id)),
              status = choice(body.status, [
                "OPEN",
                "IN_PROGRESS",
                "FIXED",
                "VERIFIED",
              ])
            const transitions: Record<string, string[]> = {
              OPEN: ["IN_PROGRESS"],
              IN_PROGRESS: ["OPEN", "FIXED"],
              FIXED: ["OPEN", "VERIFIED"],
              VERIFIED: ["OPEN"],
            }
            if (!transitions[String(bug.status)].includes(status))
              fail(409, "INVALID_BUG_TRANSITION")
            let retest = null
            if (status === "VERIFIED") {
              const original = await own(
                tx,
                "qa_results",
                user,
                String(bug.result_id),
              )
              const candidate = await own(
                tx,
                "qa_results",
                user,
                id(body.retestResultId),
              )
              if (
                candidate.status !== "PASSED" ||
                candidate.run_id === original.run_id ||
                !original.case_id ||
                candidate.case_id !== original.case_id
              )
                fail(409, "VALID_RETEST_REQUIRED")
              const { rows: later } = await tx.query(
                "SELECT r.id FROM qa_results r JOIN qa_bugs b ON b.id=$2 AND b.user_id=r.user_id WHERE r.id=$1 AND r.user_id=$3 AND b.fixed_at IS NOT NULL AND r.created_at>b.fixed_at",
                [candidate.id, bug.id, user],
              )
              if (!later.length) fail(409, "VALID_RETEST_REQUIRED")
              const candidateRun = await own(
                tx,
                "qa_runs",
                user,
                String(candidate.run_id),
              )
              const automated = await validateAutomationRetest(
                tx,
                user,
                original,
                candidate,
                candidateRun,
                bug.fixed_at,
              )
              if (!automated) {
                if (candidateRun.source !== "MANUAL")
                  fail(409, "VALID_RETEST_REQUIRED")
                await requireCandidateRetest(
                  tx,
                  user,
                  original,
                  candidate,
                  bug.fixed_at,
                )
              }
              retest = candidate.id
            }
            row = await update(tx, "qa_bugs", user, String(bug.id), {
              status,
              retest_result_id: retest,
              fixed_at:
                status === "FIXED"
                  ? (await tx.query("SELECT NOW() AS fixed_at")).rows[0]
                      .fixed_at
                  : status === "VERIFIED"
                    ? bug.fixed_at
                    : null,
            })
            break
          }
          case "agent.revoke_all": {
            const { rows } = await tx.query(
              "UPDATE qa_oauth_tokens SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL RETURNING token_hash",
              [user],
            )
            await tx.query(
              "UPDATE qa_oauth_codes SET consumed_at=NOW() WHERE user_id=$1 AND consumed_at IS NULL",
              [user],
            )
            row = { id: user, revoked: rows.length }
            break
          }
          case "automation.import": {
            if (
              Object.keys(body).some(
                (k) => !["action", "runId", "caseId", "releaseId"].includes(k),
              )
            )
              fail(400, "INVALID_AUTOMATION_INPUT")
            const runId = id(body.runId),
              caseId = id(body.caseId),
              release = maybeId(body.releaseId)
            const test = await own(tx, "qa_cases", user, caseId)
            if (release) await own(tx, "qa_releases", user, release)
            const report = await readCustomAutomationRun(tx, user, runId)
            if (report.summary.status === "IN_PROGRESS")
              fail(409, "AUTOMATION_RUN_INCOMPLETE")
            if (!["LOCAL", "QA"].includes(report.build.environment))
              fail(409, "AUTOMATION_ENVIRONMENT_UNKNOWN")
            const hash = serverAutomationHash(report, caseId, release)
            const prior = await tx.query(
              "SELECT * FROM qa_runs WHERE user_id=$1 AND runner_run_id=$2",
              [user, runId],
            )
            if (prior.rows.length) {
              if (prior.rows[0].report_hash !== hash)
                fail(409, "REPORT_ID_CONFLICT")
              const existing = await tx.query(
                "SELECT id,status FROM qa_results WHERE user_id=$1 AND run_id=$2 AND case_id=$3",
                [user, prior.rows[0].id, caseId],
              )
              if (!existing.rows.length) fail(409, "REPORT_ID_CONFLICT")
              return {
                ...prior.rows[0],
                resultId: existing.rows[0].id,
                resultStatus: existing.rows[0].status,
                replayed: true,
              }
            }
            await limit(tx, "qa_runs", user)
            await capResults(tx, user, 1)
            row = await insert(tx, "qa_runs", {
              user_id: user,
              release_id: release,
              title: "Server automation: " + report.plan.name,
              environment: report.build.environment,
              source: "IMPORTED",
              runner_run_id: runId,
              report_hash: hash,
            })
            const status =
              report.summary.status === "PASSED"
                ? "PASSED"
                : report.summary.status === "FAILED"
                  ? "FAILED"
                  : "BLOCKED"
            const result = await insert(tx, "qa_results", {
              user_id: user,
              run_id: row.id,
              case_id: caseId,
              title: test.title,
              status,
              request_id: runId,
              evidence: JSON.stringify({
                source: "SERVER_RECORDED_AUTOMATION",
                revision: report.plan.revision,
                build: report.build,
                summary: report.summary,
                steps: report.steps.map((s) => ({
                  requestId: s.requestId,
                  transport: s.transport,
                  status: s.status,
                })),
              }),
            })
            row = { ...row, resultId: result.id, resultStatus: result.status }
            break
          }
          case "report.import": {
            const report = record(body.report),
              runId = id(report.runId),
              suite = choice(report.suite, [
                "regression",
                "browser",
                "mcp",
                "kafka",
                "logs",
                "performance",
                "security",
                "correlation",
              ])
            const ownedAutomation = await tx.query(
              "SELECT id FROM audit_log WHERE user_id=$1 AND entity_type='candidate_automation_v1' AND action='CANDIDATE_AUTO_START' AND entity_id=$2 LIMIT 1",
              [user, runId],
            )
            if (ownedAutomation.rows.length)
              fail(409, "USE_SERVER_AUTOMATION_IMPORT")
            if (
              report.environment !== "local-disposable-pglite" ||
              !Array.isArray(report.checks) ||
              !report.checks.length ||
              report.checks.length > 100
            )
              fail(400, "INVALID_REPORT")
            const checks = (report.checks as unknown[]).map((v) => {
              const check = record(v),
                name = str(check.name, 500),
                status = choice(check.status, [
                  "passed",
                  "failed",
                  "skipped",
                ]).toUpperCase()
              let duration = null
              if (check.durationMs !== null && check.durationMs !== undefined) {
                if (
                  typeof check.durationMs !== "number" ||
                  !Number.isFinite(check.durationMs) ||
                  check.durationMs < 0 ||
                  check.durationMs > 2147483647
                )
                  fail(400, "INVALID_REPORT")
                duration = Math.round(check.durationMs as number)
              }
              return {
                name,
                status,
                duration,
                evidence: str(
                  suite === "performance" ||
                    suite === "security" ||
                    suite === "correlation"
                    ? check.evidence
                    : check.error,
                  2000,
                  true,
                ),
              }
            })
            if (new Set(checks.map((x) => x.name)).size !== checks.length)
              fail(400, "DUPLICATE_CHECK")
            const release = maybeId(body.releaseId)
            if (release) await own(tx, "qa_releases", user, release)
            const hash = createHash("sha256")
              .update(JSON.stringify({ suite, release, checks }))
              .digest("hex")
            const prior = await tx.query(
              "SELECT * FROM qa_runs WHERE user_id=$1 AND runner_run_id=$2",
              [user, runId],
            )
            if (prior.rows.length) {
              if (prior.rows[0].report_hash !== hash)
                fail(409, "REPORT_ID_CONFLICT")
              return { ...prior.rows[0], replayed: true }
            }
            await limit(tx, "qa_runs", user)
            await capResults(tx, user, checks.length)
            row = await insert(tx, "qa_runs", {
              user_id: user,
              release_id: release,
              title: "Imported " + suite + " report",
              environment: "LOCAL",
              source: "IMPORTED",
              runner_run_id: runId,
              report_hash: hash,
            })
            const { rows: cases } = await tx.query(
              "SELECT id,automation_ref FROM qa_cases WHERE user_id=$1 AND automation_ref IS NOT NULL",
              [user],
            )
            for (const check of checks) {
              const linked = cases.find((c) => c.automation_ref === check.name)
              await insert(tx, "qa_results", {
                user_id: user,
                run_id: row.id,
                case_id: linked?.id ?? null,
                title: check.name,
                status: check.status,
                evidence: check.evidence,
                duration_ms: check.duration,
              })
            }
            break
          }
          default:
            return fail(400, "INVALID_ACTION")
        }
        await tx.query(
          "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,'QA_WORKSPACE_WRITE','qa',$2,$3::jsonb)",
          [user, row.id, JSON.stringify({ requestId, action })],
        )
        return row
      })
    } catch (error) {
      if ((error as { code?: string }).code === "23505")
        fail(409, "QA_DUPLICATE_RECORD")
      throw error
    }
  }
  return { workspace, write }
}
