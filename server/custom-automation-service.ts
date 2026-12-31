import { createHash } from "node:crypto"
import {
  LabError,
  type Database,
  type Queryable,
  type Row,
} from "./lab-service.ts"
import { buildIdentity } from "./build-identity.ts"
import {
  executeBlindCandidate,
  initialCandidate,
  publicCandidate,
  type CandidateState,
} from "./blind-candidate-engine.ts"
import {
  parseAutomationPlan,
  PlanError,
  evaluateAssertions,
  summarizeAutomation,
  type AutomationPlan,
  type AssertionResult,
} from "../shared/custom-automation.ts"

const entity = "candidate_automation_v1"
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const automationRunLimit = 60
export type AutomationTransport = "HTTP" | "MCP"
type Start = {
  requestId: string
  plan: AutomationPlan
  build: ReturnType<typeof buildIdentity>
  transport?: AutomationTransport
  suiteBatchId?: string
}
type StepEvidence = {
  requestId: string
  index: number
  status: number
  data: Row
  assertions: AssertionResult[]
  transport?: AutomationTransport
}
export type Run = {
  id: string
  createdAt: string
  plan: AutomationPlan
  build: ReturnType<typeof buildIdentity>
  originTransport: AutomationTransport
  suiteBatchId?: string
  steps: StepEvidence[]
  summary: ReturnType<typeof summarizeAutomation>
}
export function serverAutomationHash(
  report: Run,
  caseId: string,
  release: unknown,
) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        type: "server-automation-v1",
        runId: report.id,
        caseId,
        release,
        summary: report.summary,
        steps: report.steps,
      }),
    )
    .digest("hex")
}
function validId(value: unknown) {
  if (typeof value !== "string" || !uuid.test(value))
    throw new LabError(400, "INVALID_AUTOMATION_ID")
  return value
}
function strict(input: Row, allowed: string[]) {
  if (Object.keys(input).some((k) => !allowed.includes(k)))
    throw new LabError(400, "INVALID_AUTOMATION_INPUT")
}
export async function readCustomAutomationRun(
  tx: Queryable,
  user: string,
  id: string,
): Promise<Run> {
  const start = await tx.query<{
    metadata: Start
    created_at: string
  }>(
    "SELECT metadata,created_at FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND entity_id=$3 AND action='CANDIDATE_AUTO_START' LIMIT 1",
    [user, entity, id],
  )
  if (!start.rows.length) throw new LabError(404, "AUTOMATION_RUN_NOT_FOUND")
  const { rows } = await tx.query<{ metadata: StepEvidence }>(
    "SELECT metadata FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND entity_id=$3 AND action='CANDIDATE_AUTO_STEP' ORDER BY (metadata->>'index')::int LIMIT 8",
    [user, entity, id],
  )
  const record = start.rows[0].metadata,
    steps = rows.map((r) => ({
      ...r.metadata,
      transport: r.metadata.transport ?? "HTTP" as const,
    }))
  return {
    id,
    createdAt: start.rows[0].created_at,
    plan: record.plan,
    build: record.build,
    originTransport: record.transport ?? "HTTP",
    ...(record.suiteBatchId ? { suiteBatchId: record.suiteBatchId } : {}),
    steps,
    summary: summarizeAutomation(steps, record.plan.steps.length),
  }
}
function runCommand(
  state: CandidateState,
  plan: AutomationPlan,
  index: number,
  requestId: string,
) {
  try {
    const answer = executeBlindCandidate(
      state,
      plan.steps[index].input,
      requestId,
      plan.revision,
    )
    return {
      status: answer.status,
      data: {
        ...answer.data,
        revision: plan.revision,
        build: buildIdentity(),
        state: publicCandidate(state),
      },
    }
  } catch (e) {
    if (e instanceof LabError)
      return { status: e.status, data: { error: e.code } }
    throw e
  }
}
// Shared reservation and insert helpers. The caller must hold the active learner lock.
export async function lockAutomationUser(tx: Queryable, user: string) {
  const active = await tx.query(
    "SELECT id FROM users WHERE id=$1 AND status='ACTIVE' FOR UPDATE",
    [user],
  )
  if (!active.rows.length) throw new LabError(401, "UNAUTHENTICATED")
}
export async function reserveAutomationRuns(
  tx: Queryable,
  user: string,
  count: number,
) {
  const existing = await tx.query<{ n: number }>(
    "SELECT count(*)::int n FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND action='CANDIDATE_AUTO_START'",
    [user, entity],
  )
  if (existing.rows[0].n + count > automationRunLimit)
    throw new LabError(409, "AUTOMATION_RUN_LIMIT")
}
export async function insertAutomationRun(
  tx: Queryable,
  user: string,
  plan: AutomationPlan,
  requestId: string,
  transport: AutomationTransport,
  suiteBatchId?: string,
) {
  const metadata: Start = {
    requestId,
    plan,
    build: buildIdentity(),
    transport,
    ...(suiteBatchId ? { suiteBatchId } : {}),
  }
  await tx.query(
    "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,'CANDIDATE_AUTO_START',$2,$3,$4::jsonb)",
    [user, entity, requestId, JSON.stringify(metadata)],
  )
}

export function createCustomAutomationService(db: Database) {
  async function overview(user: string) {
    // Bounded history: list only summaries, not source code or other learners' evidence.
    const { rows } = await db.query<{
      entity_id: string
      metadata: Start
      created_at: string
    }>(
      "SELECT entity_id,metadata,created_at FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND action='CANDIDATE_AUTO_START' ORDER BY created_at DESC,id DESC LIMIT 60",
      [user, entity],
    )
    const { rows: steps } = await db.query<{
      entity_id: string
      metadata: StepEvidence
    }>(
      "SELECT entity_id, jsonb_build_object('assertions',metadata->'assertions') AS metadata FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND action='CANDIDATE_AUTO_STEP' LIMIT 480",
      [user, entity],
    )
    return {
      remaining: Math.max(0, automationRunLimit - rows.length),
      runs: rows.slice(0, 20).map((r) => ({
        id: r.entity_id,
        name: r.metadata.plan.name,
        revision: r.metadata.plan.revision,
        createdAt: r.created_at,
        summary: summarizeAutomation(
          steps
            .filter((s) => s.entity_id === r.entity_id)
            .map((s) => s.metadata),
          r.metadata.plan.steps.length,
        ),
      })),
    }
  }
  async function start(
    user: string,
    input: Row,
    requestId: string,
    transport: AutomationTransport = "HTTP",
  ) {
    strict(input, ["action", "plan"])
    let plan: AutomationPlan
    try {
      plan = parseAutomationPlan(input.plan)
    } catch (e) {
      if (e instanceof PlanError) throw new LabError(400, e.message)
      throw e
    }
    return db.transaction(async (tx) => {
      await lockAutomationUser(tx, user)
      await reserveAutomationRuns(tx, user, 1)
      await insertAutomationRun(tx, user, plan, requestId, transport)
      return {
        status: 201,
        data: await readCustomAutomationRun(tx, user, requestId),
      }
    })
  }
  async function step(
    user: string,
    input: Row,
    requestId: string,
    transport: AutomationTransport = "HTTP",
  ) {
    strict(input, ["action", "runId", "index"])
    const id = validId(input.runId)
    if (
      typeof input.index !== "number" ||
      !Number.isSafeInteger(input.index) ||
      input.index < 0 ||
      input.index > 7
    )
      throw new LabError(400, "INVALID_AUTOMATION_INDEX")
    const index = input.index
    return db.transaction(async (tx) => {
      await lockAutomationUser(tx, user)
      const run = await readCustomAutomationRun(tx, user, id)
      if (index !== run.steps.length || index >= run.plan.steps.length)
        throw new LabError(409, "AUTOMATION_STEP_ORDER")
      const build = buildIdentity()
      if (
        run.build.commit !== build.commit ||
        run.build.environment !== build.environment
      )
        throw new LabError(409, "AUTOMATION_BUILD_CHANGED")
      const state = initialCandidate()
      for (const prior of run.steps)
        runCommand(state, run.plan, prior.index, prior.requestId)
      const actual = runCommand(state, run.plan, index, requestId)
      const assertions = evaluateAssertions(
        run.plan.steps[index].assertions,
        actual,
      )
      const evidence: StepEvidence = {
        requestId,
        index,
        status: actual.status,
        data: actual.data,
        assertions,
        transport,
      }
      await tx.query(
        "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,'CANDIDATE_AUTO_STEP',$2,$3,$4::jsonb)",
        [user, entity, id, JSON.stringify(evidence)],
      )
      const steps = [...run.steps, evidence]
      // The HTTP route sends this exact status, even if an assertion expects a 4xx.
      return {
        status: actual.status,
        data: {
          runId: id,
          step: evidence,
          summary: summarizeAutomation(steps, run.plan.steps.length),
        },
      }
    })
  }
  async function get(user: string, id: string) {
    return readCustomAutomationRun(db, user, validId(id))
  }
  return { overview, start, step, get }
}
