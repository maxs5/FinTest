import { LabError, type Database, type Row } from "./lab-service.ts"
import { practiceTasks } from "./practice-catalog.ts"
import { executeCandidate } from "./practice-sandbox.ts"

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const keyPattern = /^[a-zA-Z0-9_-]{1,100}$/
type Progress = {
  task_key: string
  status: string
  balance_cents: number
  received_cents: number
  generation: number
  result_id: string | null
  bug_id: string | null
}
type Call = {
  amount: string
  response: Row
  request_id: string
}

function keys(input: Row, allowed: string[]) {
  if (Object.keys(input).some((k) => !allowed.includes(k)))
    throw new LabError(400, "INVALID_PRACTICE_INPUT")
}

export function createPracticeService(db: Database) {
  async function overview(userId: string) {
    const progress = await db.query(
      "SELECT task_key,status,balance_cents,received_cents,generation,result_id,bug_id,started_at,submitted_at FROM qa_practice_progress WHERE user_id=$1",
      [userId],
    )
    const calls = await db.query(
      "SELECT task_key,generation,request_id,amount,idempotency_key,http_status,response,created_at FROM qa_practice_calls WHERE user_id=$1 ORDER BY created_at DESC,request_id",
      [userId],
    )
    const results = await db.query(
      "SELECT r.id,r.title,r.status,r.request_id,c.title AS case_title FROM qa_results r JOIN qa_cases c ON c.id=r.case_id AND c.user_id=r.user_id JOIN qa_runs run ON run.id=r.run_id AND run.user_id=r.user_id WHERE r.user_id=$1 AND run.source='MANUAL' AND r.status IN ('PASSED','FAILED') ORDER BY r.created_at DESC LIMIT 250",
      [userId],
    )
    const bugs = await db.query(
      "SELECT id,result_id,title,status FROM qa_bugs WHERE user_id=$1 ORDER BY created_at DESC LIMIT 250",
      [userId],
    )
    return {
      tasks: practiceTasks,
      progress: progress.rows,
      calls: calls.rows,
      results: results.rows,
      bugs: bugs.rows,
    }
  }

  async function write(userId: string, input: Row, requestId: string): Promise<{
    status: number
    data: Row
  }> {
    const task = practiceTasks.find((t) => t.key === input.taskKey)
    if (!task) throw new LabError(404, "PRACTICE_TASK_NOT_FOUND")
    return db.transaction(async (tx) => {
      const active = await tx.query(
        "SELECT id FROM users WHERE id=$1 AND status='ACTIVE' FOR UPDATE",
        [userId],
      )
      if (!active.rows.length) throw new LabError(401, "UNAUTHENTICATED")
      if (input.action === "start") {
        keys(input, ["action", "taskKey"])
        await tx.query(
          "INSERT INTO qa_practice_progress(user_id,task_key) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [userId, task.key],
        )
        return { status: 200, data: { taskKey: task.key } }
      }
      const { rows } = await tx.query<Progress>(
        "SELECT task_key,status,balance_cents,received_cents,generation,result_id,bug_id FROM qa_practice_progress WHERE user_id=$1 AND task_key=$2 FOR UPDATE",
        [userId, task.key],
      )
      const state = rows[0]
      if (!state) throw new LabError(404, "PRACTICE_NOT_STARTED")
      if (state.status !== "IN_PROGRESS")
        throw new LabError(409, "PRACTICE_ALREADY_SUBMITTED")
      if (input.action === "submit") {
        keys(input, ["action", "taskKey", "resultId", "bugId"])
        const resultId = input.resultId,
          bugId = input.bugId ?? null
        if (
          typeof resultId !== "string" ||
          !uuid.test(resultId) ||
          (bugId !== null && (typeof bugId !== "string" || !uuid.test(bugId)))
        )
          throw new LabError(400, "INVALID_PRACTICE_EVIDENCE")
        const { rows: results } = await tx.query<{
          id: string
          status: string
          request_id: string | null
        }>(
          "SELECT r.id,r.status,r.request_id FROM qa_results r JOIN qa_runs run ON run.id=r.run_id AND run.user_id=r.user_id WHERE r.id=$1 AND r.user_id=$2 AND r.case_id IS NOT NULL AND r.status IN ('PASSED','FAILED') AND run.source='MANUAL'",
          [resultId, userId],
        )
        const result = results[0]
        if (!result) throw new LabError(404, "PRACTICE_RESULT_NOT_FOUND")
        if (task.mode === "SANDBOX") {
          if (result.status !== "FAILED" || !bugId || !result.request_id)
            throw new LabError(400, "SANDBOX_FAILED_RESULT_AND_BUG_REQUIRED")
          const call = await tx.query(
            "SELECT request_id FROM qa_practice_calls WHERE user_id=$1 AND task_key=$2 AND request_id=$3",
            [userId, task.key, result.request_id],
          )
          if (!call.rows.length)
            throw new LabError(400, "SANDBOX_REQUEST_ID_REQUIRED")
        }
        if (bugId !== null) {
          const bug = await tx.query(
            "SELECT id FROM qa_bugs WHERE id=$1 AND user_id=$2 AND result_id=$3",
            [bugId, userId, resultId],
          )
          if (!bug.rows.length)
            throw new LabError(404, "PRACTICE_BUG_NOT_FOUND")
        }
        await tx.query(
          "UPDATE qa_practice_progress SET status='SUBMITTED', result_id=$3,bug_id=$4,submitted_at=NOW() WHERE user_id=$1 AND task_key=$2",
          [userId, task.key, resultId, bugId],
        )
        return { status: 200, data: { taskKey: task.key, status: "SUBMITTED" } }
      }
      if (input.action === "sandbox.reset") {
        keys(input, ["action", "taskKey"])
        if (task.mode !== "SANDBOX" || state.generation >= 5)
          throw new LabError(409, "SANDBOX_RESET_LIMIT")
        await tx.query(
          "UPDATE qa_practice_progress SET balance_cents=100000,received_cents=0,generation=generation+1 WHERE user_id=$1 AND task_key=$2",
          [userId, task.key],
        )
        return {
          status: 200,
          data: { taskKey: task.key, generation: state.generation + 1 },
        }
      }
      if (input.action === "sandbox.run") {
        keys(input, ["action", "taskKey", "amount", "idempotencyKey"])
        if (task.mode !== "SANDBOX")
          throw new LabError(400, "NOT_A_SANDBOX_TASK")
        if (
          typeof input.amount !== "string" ||
          input.amount.length > 32 ||
          typeof input.idempotencyKey !== "string" ||
          !keyPattern.test(input.idempotencyKey)
        )
          throw new LabError(400, "INVALID_SANDBOX_INPUT")
        const count = await tx.query<{ n: number }>(
          "SELECT count(*)::int AS n FROM qa_practice_calls WHERE user_id=$1 AND task_key=$2 AND generation=$3",
          [userId, task.key, state.generation],
        )
        if (count.rows[0].n >= 60) throw new LabError(409, "SANDBOX_CALL_LIMIT")
        const { rows: prior } = await tx.query<Call>(
          "SELECT amount,response,request_id FROM qa_practice_calls WHERE user_id=$1 AND task_key=$2 AND idempotency_key=$3 AND generation=$4 AND http_status IN (200,201) ORDER BY created_at ASC,request_id LIMIT 1",
          [userId, task.key, input.idempotencyKey, state.generation],
        )
        const answer = executeCandidate(task, state, input.amount, prior[0])
        await tx.query(
          "UPDATE qa_practice_progress SET balance_cents=$3,received_cents=$4 WHERE user_id=$1 AND task_key=$2",
          [
            userId,
            task.key,
            answer.state.balance_cents,
            answer.state.received_cents,
          ],
        )
        await tx.query(
          "INSERT INTO qa_practice_calls(user_id,task_key,request_id,amount,idempotency_key,http_status,response,generation) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)",
          [
            userId,
            task.key,
            requestId,
            input.amount,
            input.idempotencyKey,
            answer.status,
            JSON.stringify(answer.response),
            state.generation,
          ],
        )
        return { status: answer.status, data: answer.response }
      }
      throw new LabError(400, "INVALID_PRACTICE_ACTION")
    })
  }
  return { overview, write }
}
