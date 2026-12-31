import { randomUUID } from "node:crypto"
import {
  LabError,
  type Database,
  type Queryable,
  type Row,
} from "./lab-service.ts"
import {
  insertAutomationRun,
  lockAutomationUser,
  reserveAutomationRuns,
  readCustomAutomationRun,
  type AutomationTransport,
  type Run,
} from "./custom-automation-service.ts"
import {
  candidateRevisions,
  type CandidateRevision,
} from "../shared/candidate-revisions.ts"
import type { AutomationPlan } from "../shared/custom-automation.ts"

const entity = "candidate_regression_suite_v1"
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const suiteLimit = 12
const planLimit = 5
type Suite = {
  name: string
  sourceRunIds: string[]
  plans: AutomationPlan[]
}
type Batch = {
  suiteId: string
  revision: CandidateRevision
  runIds: string[]
  name: string
}
function id(value: unknown) {
  if (typeof value !== "string" || !uuid.test(value))
    throw new LabError(400, "INVALID_SUITE_ID")
  return value.toLowerCase()
}
function strict(input: Row, keys: string[]) {
  if (Object.keys(input).some((k) => !keys.includes(k)))
    throw new LabError(400, "INVALID_SUITE_INPUT")
}
async function read<T>(
  tx: Queryable,
  user: string,
  action: string,
  recordId: string,
) {
  const { rows } = await tx.query<{
    metadata: T
    created_at: string
  }>(
    "SELECT metadata,created_at FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND action=$3 AND entity_id=$4 LIMIT 1",
    [user, entity, action, recordId],
  )
  return rows[0]
}
async function write(
  tx: Queryable,
  user: string,
  action: string,
  recordId: string,
  value: unknown,
) {
  await tx.query(
    "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5::jsonb)",
    [user, action, entity, recordId, JSON.stringify(value)],
  )
}
function batchSummary(runs: Run[]) {
  const count = (status: string) =>
    runs.filter((r) => r.summary.status === status).length
  const pending = count("IN_PROGRESS"),
    failed = count("FAILED"),
    partial = count("PARTIAL"),
    passed = count("PASSED")
  return {
    total: runs.length,
    pending,
    failed,
    partial,
    passed,
    status: pending
      ? "IN_PROGRESS"
      : failed
        ? "FAILED"
        : partial
          ? "PARTIAL"
          : "PASSED",
  }
}
export function createRegressionSuiteService(db: Database) {
  async function batch(user: string, raw: unknown, tx: Queryable = db) {
    const batchId = id(raw)
    const record = await read<Batch>(tx, user, "SUITE_BATCH_START", batchId)
    if (!record) throw new LabError(404, "SUITE_BATCH_NOT_FOUND")
    const runs = []
    for (const runId of record.metadata.runIds)
      runs.push(await readCustomAutomationRun(tx, user, runId))
    return {
      id: batchId,
      createdAt: record.created_at,
      ...record.metadata,
      runs,
      summary: batchSummary(runs),
    }
  }
  async function list(user: string) {
    const suites = await db.query<{
      entity_id: string
      metadata: Suite
      created_at: string
    }>(
      "SELECT entity_id,metadata,created_at FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND action='SUITE_CREATED' ORDER BY created_at DESC,id DESC LIMIT 12",
      [user, entity],
    )
    const batches = await db.query<{
      entity_id: string
      metadata: Batch
      created_at: string
    }>(
      "SELECT entity_id,metadata,created_at FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND action='SUITE_BATCH_START' ORDER BY created_at DESC,id DESC LIMIT 60",
      [user, entity],
    )
    return {
      remainingSuites: suiteLimit - suites.rows.length,
      suites: suites.rows.map((r) => ({
        id: r.entity_id,
        name: r.metadata.name,
        createdAt: r.created_at,
        plans: r.metadata.plans.map((p) => ({
          name: p.name,
          steps: p.steps.length,
        })),
      })),
      batches: batches.rows.map((r) => ({
        id: r.entity_id,
        createdAt: r.created_at,
        ...r.metadata,
      })),
    }
  }
  async function create(user: string, input: Row, requestId: string) {
    strict(input, ["action", "name", "sourceRunIds"])
    if (
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.length > 80 ||
      !Array.isArray(input.sourceRunIds) ||
      input.sourceRunIds.length < 1 ||
      input.sourceRunIds.length > planLimit
    )
      throw new LabError(400, "INVALID_SUITE_INPUT")
    const sourceRunIds = input.sourceRunIds.map(id)
    if (new Set(sourceRunIds).size !== sourceRunIds.length)
      throw new LabError(400, "DUPLICATE_SUITE_SOURCE")
    const name = input.name.trim()
    return db.transaction(async (tx) => {
      await lockAutomationUser(tx, user)
      const { rows } = await tx.query<{ n: number }>(
        "SELECT count(*)::int n FROM audit_log WHERE user_id=$1 AND entity_type=$2 AND action='SUITE_CREATED'",
        [user, entity],
      )
      if (rows[0].n >= suiteLimit) throw new LabError(409, "SUITE_LIMIT")
      const plans = []
      for (const source of sourceRunIds) {
        const run = await readCustomAutomationRun(tx, user, source)
        if (run.summary.status === "IN_PROGRESS")
          throw new LabError(409, "SUITE_SOURCE_INCOMPLETE")
        plans.push(run.plan)
      }
      await write(tx, user, "SUITE_CREATED", requestId, {
        name,
        sourceRunIds,
        plans,
      } satisfies Suite)
      return { id: requestId, name, sourceRunIds, plans }
    })
  }
  async function start(
    user: string,
    input: Row,
    transport: AutomationTransport = "HTTP",
  ) {
    strict(input, ["action", "suiteId", "revision", "executionKey"])
    const suiteId = id(input.suiteId),
      key = id(input.executionKey)
    const revision = candidateRevisions.find((v) => v === input.revision)
    if (!revision) throw new LabError(400, "INVALID_CANDIDATE_REVISION")
    return db.transaction(async (tx) => {
      await lockAutomationUser(tx, user)
      const existing = await read<Batch>(tx, user, "SUITE_BATCH_START", key)
      if (existing) {
        if (
          existing.metadata.suiteId !== suiteId ||
          existing.metadata.revision !== revision
        )
          throw new LabError(409, "SUITE_EXECUTION_CONFLICT")
        return { ...(await batch(user, key, tx)), replayed: true }
      }
      const suite = await read<Suite>(tx, user, "SUITE_CREATED", suiteId)
      if (!suite) throw new LabError(404, "SUITE_NOT_FOUND")
      await reserveAutomationRuns(tx, user, suite.metadata.plans.length)
      const runIds = []
      for (const plan of suite.metadata.plans) {
        const runId = randomUUID()
        await insertAutomationRun(
          tx,
          user,
          { ...plan, revision },
          runId,
          transport,
          key,
        )
        runIds.push(runId)
      }
      await write(tx, user, "SUITE_BATCH_START", key, {
        suiteId,
        revision,
        runIds,
        name: suite.metadata.name,
      } satisfies Batch)
      return { ...(await batch(user, key, tx)), replayed: false }
    })
  }
  return { list, create, start, batch }
}
