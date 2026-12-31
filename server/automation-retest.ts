import { LabError, type Queryable, type Row } from "./lab-service.ts"
import {
  readCustomAutomationRun,
  serverAutomationHash,
} from "./custom-automation-service.ts"

async function isAutomation(
  tx: Queryable,
  user: string,
  request: unknown,
  fixed: unknown,
) {
  if (typeof request !== "string") return undefined
  const { rows } = await tx.query<{ later: boolean }>(
    "SELECT created_at > $3::timestamptz AS later FROM audit_log WHERE user_id=$1 AND entity_type='candidate_automation_v1' AND entity_id=$2 AND action='CANDIDATE_AUTO_START' LIMIT 1",
    [user, request, fixed],
  )
  return rows[0]
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]"
  if (value !== null && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    )
  return JSON.stringify(value)
}
// A persisted custom automation report is independently recorded by our server,
// unlike client-supplied import. It can support retest only with the same plan,
// newer revision, all checks executed/passed, and a fresh run after FIXED.
export async function validateAutomationRetest(
  tx: Queryable,
  user: string,
  original: Row,
  candidate: Row,
  candidateRun: Row,
  fixed: unknown,
): Promise<boolean> {
  if (!(await isAutomation(tx, user, original.request_id, fixed))) return false
  const after = await isAutomation(tx, user, candidate.request_id, fixed)
  if (
    !after?.later ||
    candidateRun.source !== "IMPORTED" ||
    candidateRun.runner_run_id !== candidate.request_id
  )
    throw new LabError(409, "AUTOMATION_RETEST_EVIDENCE_REQUIRED")
  const beforeRun = await readCustomAutomationRun(
    tx,
    user,
    String(original.request_id),
  )
  const afterRun = await readCustomAutomationRun(
    tx,
    user,
    String(candidate.request_id),
  )
  if (
    candidateRun.report_hash !==
    serverAutomationHash(
      afterRun,
      String(candidate.case_id),
      candidateRun.release_id,
    )
  )
    throw new LabError(409, "AUTOMATION_RETEST_EVIDENCE_REQUIRED")
  if (
    beforeRun.summary.status !== "FAILED" ||
    beforeRun.plan.revision !== "candidate-v1" ||
    afterRun.plan.revision !== "candidate-v2" ||
    afterRun.summary.status !== "PASSED" ||
    canonical(beforeRun.plan.steps) !== canonical(afterRun.plan.steps)
  )
    throw new LabError(409, "AUTOMATION_RETEST_EVIDENCE_REQUIRED")
  return true
}
