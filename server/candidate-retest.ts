import { LabError, type Queryable, type Row } from "./lab-service.ts"

type CandidateEvidence = {
  entity_type: string
  input: Row
  occurred_after_fix: boolean
}

async function evidence(
  tx: Queryable,
  user: string,
  request: unknown,
  fixed: unknown,
) {
  if (typeof request !== "string") return undefined
  const { rows } = await tx.query<CandidateEvidence>(
    "SELECT entity_type,metadata->'input' AS input,created_at > $3::timestamptz AS occurred_after_fix FROM audit_log WHERE user_id=$1 AND entity_type IN ('blind_candidate_v1','blind_candidate_v2') AND metadata->>'requestId'=$2 AND action='CANDIDATE_REQUEST' LIMIT 1",
    [user, request, fixed],
  )
  return rows[0]
}
function stableInput(value: Row) {
  return JSON.stringify(
    Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
  )
}

// Ordinary QA records keep their existing manual retest contract. Real candidate
// evidence adds a strictly newer revision, same triggering command, and chronology.
export async function requireCandidateRetest(
  tx: Queryable,
  user: string,
  original: Row,
  retest: Row,
  fixed: unknown,
) {
  const before = await evidence(tx, user, original.request_id, fixed)
  if (!before) return
  const after = await evidence(tx, user, retest.request_id, fixed)
  if (
    before.entity_type !== "blind_candidate_v1" ||
    !after ||
    after.entity_type !== "blind_candidate_v2" ||
    !after.occurred_after_fix ||
    before.input.operation === "reset" ||
    stableInput(before.input) !== stableInput(after.input)
  )
    throw new LabError(409, "CANDIDATE_RETEST_EVIDENCE_REQUIRED")
}
