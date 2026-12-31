import { LabError, type Database, type Row } from "./lab-service.ts"

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const validIds = (values: unknown[]) => [
  ...new Set(
    values
      .filter((v): v is string => typeof v === "string" && uuid.test(v))
      .map((v) => v.toLowerCase()),
  ),
]
const auditFields = "id,action,entity_type,entity_id,metadata,created_at"
const scope =
  "(a.user_id=$1 OR EXISTS(SELECT 1 FROM lab_recipients r WHERE r.user_id=$1 AND r.account_id=a.id))"
type EventRow = {
  id: string
  operation_id: string
  source_request_id: string
  notification_id: string | null
}
type AuditRow = {
  id: string
  action: string
  entity_type: string
  entity_id: string | null
  metadata: Row
}
type AttemptRow = { request_id: string }
type CandidateRow = {
  request_id: string
  task_key: string
  generation: number
  idempotency_key: string
}

/** Bounded, consistent evidence read. No inferred HTTP statuses or QA passes. */
export async function readTrace(db: Database, userId: string, input: string) {
  if (!uuid.test(input)) throw new LabError(400, "INVALID_REQUEST_ID")
  const requested = input.toLowerCase()
  return db.transaction(async (tx) => {
    await tx.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
    const active = await tx.query(
      "SELECT id FROM users WHERE id=$1 AND status='ACTIVE'",
      [userId],
    )
    if (!active.rows.length) throw new LabError(401, "UNAUTHENTICATED")
    // Only trusted consumer audit metadata can map a worker request to its source.
    const exact = await tx.query<{ source: string }>(
      "SELECT metadata->>'sourceRequestId' AS source FROM audit_log WHERE user_id=$1 AND entity_type='event' AND metadata->>'requestId'=$2 ORDER BY created_at,id LIMIT 1",
      [userId, requested],
    )
    const root = validIds(exact.rows.map((r) => r.source))[0] ?? requested
    const audits = (
      await tx.query<AuditRow>(
        "SELECT " +
          auditFields +
          " FROM audit_log WHERE user_id=$1 AND (metadata->>'requestId'=$2 OR metadata->>'sourceRequestId'=$2 OR metadata->>'requestId'=$3) ORDER BY created_at,id LIMIT 101",
        [userId, root, requested],
      )
    ).rows
    const events = (
      await tx.query<EventRow>(
        "SELECT id,event_type,operation_id,source_request_id,payload,status,attempts,last_error,notification_id,created_at,processed_at FROM lab_events WHERE user_id=$1 AND source_request_id=$2 ORDER BY created_at,id LIMIT 101",
        [userId, root],
      )
    ).rows
    const attempts = (
      await tx.query<AttemptRow>(
        "SELECT a.event_id,a.action,a.mode,a.result_status,a.result_attempts,a.request_id,a.created_at FROM lab_event_attempts a JOIN lab_events e ON e.id=a.event_id AND e.user_id=a.user_id WHERE a.user_id=$1 AND e.source_request_id=$2 ORDER BY a.created_at,a.request_id LIMIT 101",
        [userId, root],
      )
    ).rows
    const notifications = (
      await tx.query(
        "SELECT n.id,n.type,n.title,n.message,n.created_at,e.id AS event_id FROM notifications n JOIN lab_events e ON e.notification_id=n.id AND e.user_id=n.user_id WHERE e.user_id=$1 AND e.source_request_id=$2 ORDER BY n.created_at,n.id LIMIT 101",
        [userId, root],
      )
    ).rows
    // Candidate requests are grouped only within the same owned task/generation/key.
    const candidate = (
      await tx.query<CandidateRow>(
        "SELECT request_id,task_key,generation,idempotency_key FROM qa_practice_calls WHERE user_id=$1 AND request_id=$2 LIMIT 1",
        [userId, requested],
      )
    ).rows[0]
    const practice = candidate
      ? (
          await tx.query<CandidateRow>(
            "SELECT task_key,generation,request_id,amount,idempotency_key,http_status,response,created_at FROM qa_practice_calls WHERE user_id=$1 AND task_key=$2 AND generation=$3 AND idempotency_key=$4 ORDER BY created_at,request_id LIMIT 101",
            [
              userId,
              candidate.task_key,
              candidate.generation,
              candidate.idempotency_key,
            ],
          )
        ).rows
      : []
    const operationIds = validIds([
      ...events.map((e) => e.operation_id),
      ...audits
        .filter(
          (a) =>
            [
              "TRANSFER_COMPLETED",
              "PAYMENT_COMPLETED",
              "EXCHANGE_COMPLETED",
            ].includes(a.action) &&
            ["transfer", "payment", "exchange"].includes(a.entity_type),
        )
        .map((a) => a.entity_id),
    ])
    const operations: Row[] = []
    if (operationIds.length) {
      const transfers = await tx.query(
        "SELECT 'TRANSFER' AS kind,t.id,t.source_account_id,t.destination_account_id,t.amount::text,t.currency,t.status,t.created_at FROM transfers t JOIN accounts a ON a.id=t.source_account_id WHERE a.user_id=$1 AND t.id=ANY($2::uuid[]) ORDER BY t.created_at,t.id LIMIT 101",
        [userId, operationIds],
      )
      const payments = await tx.query(
        "SELECT 'PAYMENT' AS kind,p.id,p.account_id,p.card_id,p.merchant_name,p.amount::text,p.currency,p.status,p.created_at FROM payments p JOIN accounts a ON a.id=p.account_id WHERE a.user_id=$1 AND p.id=ANY($2::uuid[]) ORDER BY p.created_at,p.id LIMIT 101",
        [userId, operationIds],
      )
      const exchanges = await tx.query(
        "SELECT 'EXCHANGE' AS kind,id,source_account_id,destination_account_id,amount::text,received::text,fee::text,rate::text,created_at FROM lab_exchanges WHERE user_id=$1 AND id=ANY($2::uuid[]) ORDER BY created_at,id LIMIT 101",
        [userId, operationIds],
      )
      operations.push(...transfers.rows, ...payments.rows, ...exchanges.rows)
    }
    const ledger = operationIds.length
      ? (
          await tx.query(
            "SELECT t.id,t.account_id,CASE WHEN a.user_id=$1 THEN 'OWN' ELSE 'RECIPIENT' END AS account_role,t.type,t.direction,t.amount::text,t.currency,t.balance_after::text,t.status,t.reference,t.created_at FROM transactions t JOIN accounts a ON a.id=t.account_id WHERE " +
              scope +
              " AND t.reference=ANY($2::text[]) ORDER BY t.created_at,t.id LIMIT 101",
            [userId, operationIds],
          )
        ).rows
      : []
    const related = validIds([
      requested,
      root,
      ...audits.map((a) => a.metadata.requestId),
      ...attempts.map((a) => a.request_id),
      ...practice.map((p) => p.request_id),
    ])
    const qa = (
      await tx.query(
        "SELECT r.id AS result_id,r.title AS result_title,r.status AS result_status,r.evidence,r.request_id,r.created_at,c.id AS case_id,c.title AS case_title,req.id AS requirement_id,req.title AS requirement_title,run.title AS run_title,run.source AS run_source,run.environment,b.id AS bug_id,b.title AS bug_title,b.status AS bug_status FROM qa_results r JOIN qa_runs run ON run.id=r.run_id AND run.user_id=r.user_id LEFT JOIN qa_cases c ON c.id=r.case_id AND c.user_id=r.user_id LEFT JOIN qa_requirements req ON req.id=c.requirement_id AND req.user_id=c.user_id LEFT JOIN qa_bugs b ON b.result_id=r.id AND b.user_id=r.user_id WHERE r.user_id=$1 AND r.request_id=ANY($2::uuid[]) ORDER BY r.created_at,r.id LIMIT 101",
        [userId, related],
      )
    ).rows
    const systemEvidence =
      audits.length +
        events.length +
        attempts.length +
        notifications.length +
        operations.length +
        ledger.length +
        practice.length >
      0
    const sections = {
      audits,
      events,
      attempts,
      notifications,
      operations,
      ledger,
      practice,
      qa,
    }
    const truncated = Object.entries(sections)
      .filter(([, rows]) => rows.length > 100)
      .map(([name]) => name)
    return {
      requestId: requested,
      sourceRequestId: root,
      relatedRequestIds: related,
      evidenceStatus: systemEvidence
        ? "FOUND"
        : qa.length
          ? "DECLARED_ONLY"
          : "NOT_FOUND",
      // A bank reset can remove operation/ledger/event records while preserving audit.
      operationReferenceCount: operationIds.length,
      truncated,
      ...Object.fromEntries(
        Object.entries(sections).map(([name, rows]) => [
          name,
          rows.slice(0, 100),
        ]),
      ),
    }
  })
}
