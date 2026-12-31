import {
  LabError,
  type Database,
  type Queryable,
  type Row,
} from "./lab-service.ts"
import { requireTeamRole } from "./team-access.ts"
import {
  executeBlindCandidate,
  initialCandidate,
  publicCandidate,
} from "./blind-candidate-engine.ts"
import { blindDefects, correctedInV2 } from "./blind-candidate-catalog.ts"
import { candidateEntity } from "./candidate-build.ts"
import { buildIdentity } from "./build-identity.ts"
import type { CandidateRevision } from "../shared/candidate-revisions.ts"

const limit = 300
type Call = {
  requestId: string
  input: Row
  status: number
  data: Row
  sequence: number
  revision?: CandidateRevision
  build?: ReturnType<typeof buildIdentity>
}
async function history(
  tx: Queryable,
  userId: string,
  revision: CandidateRevision,
): Promise<Call[]> {
  const { rows } = await tx.query<{ metadata: Call }>(
    "SELECT metadata FROM audit_log WHERE user_id=$1 AND entity_type=$2 ORDER BY (metadata->>'sequence')::int LIMIT 301",
    [userId, candidateEntity(revision)],
  )
  return rows.map((r) => r.metadata)
}
function replay(calls: Call[], revision: CandidateRevision) {
  const state = initialCandidate()
  let lastReset = -1
  for (const [index, call] of calls.entries())
    if (call.input.operation === "reset") lastReset = index
  for (const call of calls.slice(lastReset + 1))
    executeBlindCandidate(state, call.input, call.requestId, revision)
  return state
}
export function createBlindCandidateService(db: Database) {
  async function overview(userId: string, revision: CandidateRevision) {
    const calls = await history(db, userId, revision)
    return {
      revision,
      build: buildIdentity(),
      state: publicCandidate(replay(calls, revision)),
      calls: calls.slice(-40).reverse(),
      remaining: Math.max(0, limit - calls.length),
    }
  }
  async function catalog(
    userId: string,
    role: string,
    revision: CandidateRevision,
  ) {
    if (role !== "MENTOR") throw new LabError(403, "TEAM_ACCESS_DENIED")
    return db.transaction(async (tx) => {
      await requireTeamRole(tx, userId, "MENTOR")
      return {
        revision,
        defects:
          revision === "candidate-v1"
            ? blindDefects
            : blindDefects.filter((d) => !correctedInV2.has(d.id)),
      }
    })
  }
  async function run(
    userId: string,
    input: Row,
    requestId: string,
    revision: CandidateRevision,
  ): Promise<{
    status: number
    data: Row
  }> {
    return db.transaction(async (tx) => {
      const active = await tx.query(
        "SELECT id FROM users WHERE id=$1 AND status='ACTIVE' FOR UPDATE",
        [userId],
      )
      if (!active.rows.length) throw new LabError(401, "UNAUTHENTICATED")
      const calls = await history(tx, userId, revision)
      if (calls.length >= limit) throw new LabError(409, "CANDIDATE_CALL_LIMIT")
      const state = replay(calls, revision)
      const answer = executeBlindCandidate(state, input, requestId, revision)
      const record: Call = {
        requestId,
        input,
        status: answer.status,
        data: answer.data,
        sequence: calls.length + 1,
        revision,
        build: buildIdentity(),
      }
      // The candidate is an independent, bounded event stream. Audit stores actual inputs/results;
      // synthetic state is replayed deterministically, never written to banking tables.
      await tx.query(
        "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,'CANDIDATE_REQUEST',$2,$3,$4::jsonb)",
        [userId, candidateEntity(revision), requestId, JSON.stringify(record)],
      )
      return {
        status: answer.status,
        data: {
          ...answer.data,
          revision,
          build: record.build,
          state: publicCandidate(state),
        },
      }
    })
  }
  return { overview, catalog, run }
}
