import { randomUUID } from "node:crypto"
import { LabError, type Database } from "./lab-service.ts"
import type {
  ConsistencyReport,
  ConsistencyResult,
} from "../shared/qa-checks.ts"

const rowLimit = 100
const checks = [
  {
    id: "ACCOUNT-LEDGER",
    sql: `SELECT a.id, a.balance=a.available_balance AND a.balance=COALESCE(
      (SELECT SUM(CASE WHEN t.direction='CREDIT' THEN t.amount ELSE -t.amount END)
       FROM transactions t WHERE t.account_id=a.id AND t.status='COMPLETED'),0) AS valid
      FROM accounts a WHERE a.user_id=$1 OR EXISTS(
       SELECT 1 FROM lab_recipients r WHERE r.user_id=$1 AND r.account_id=a.id)
      ORDER BY a.id LIMIT 101`,
  },
  {
    id: "TRANSFER-LEDGER",
    sql: `SELECT b.id, (SELECT COUNT(*)=2
      AND COUNT(*) FILTER (WHERE t.type='TRANSFER' AND t.status='COMPLETED' AND t.direction='DEBIT' AND t.account_id=b.source_account_id AND t.amount=b.amount AND t.currency=b.currency)=1
      AND COUNT(*) FILTER (WHERE t.type='TRANSFER' AND t.status='COMPLETED' AND t.direction='CREDIT' AND t.account_id=b.destination_account_id AND t.amount=b.amount AND t.currency=b.currency)=1
      FROM transactions t WHERE t.reference=b.id::text) AS valid
      FROM transfers b JOIN accounts a ON a.id=b.source_account_id
      WHERE a.user_id=$1 AND b.status='COMPLETED' ORDER BY b.created_at DESC,b.id LIMIT 101`,
  },
  {
    id: "PAYMENT-LEDGER",
    sql: `SELECT b.id, (SELECT COUNT(*)=1
      AND COUNT(*) FILTER (WHERE t.type='PAYMENT' AND t.status='COMPLETED' AND t.direction='DEBIT' AND t.account_id=b.account_id AND t.amount=b.amount AND t.currency=b.currency)=1
      FROM transactions t WHERE t.reference=b.id::text) AS valid
      FROM payments b JOIN accounts a ON a.id=b.account_id
      WHERE a.user_id=$1 AND b.status='COMPLETED' ORDER BY b.created_at DESC,b.id LIMIT 101`,
  },
  {
    id: "FX-LEDGER",
    sql: `SELECT b.id, b.rate=1.10 AND b.fee=ROUND(b.amount*0.01,2) AND b.received=ROUND((b.amount-b.fee)*b.rate,2)
      AND (SELECT COUNT(*)=2
      AND COUNT(*) FILTER (WHERE t.type='EXCHANGE' AND t.status='COMPLETED' AND t.direction='DEBIT' AND t.account_id=b.source_account_id AND t.amount=b.amount AND t.currency='EUR')=1
      AND COUNT(*) FILTER (WHERE t.type='EXCHANGE' AND t.status='COMPLETED' AND t.direction='CREDIT' AND t.account_id=b.destination_account_id AND t.amount=b.received AND t.currency='USD')=1
      FROM transactions t WHERE t.reference=b.id::text) AS valid
      FROM lab_exchanges b WHERE b.user_id=$1 ORDER BY b.created_at DESC,b.id LIMIT 101`,
  },
  {
    id: "EVENT-DELIVERY",
    sql: `SELECT e.id, (CASE WHEN e.status='PROCESSED' THEN EXISTS(
       SELECT 1 FROM notifications n WHERE n.id=e.notification_id AND n.user_id=e.user_id)
       ELSE e.notification_id IS NULL END)
      AND EXISTS(SELECT 1 FROM audit_log a WHERE a.user_id=e.user_id AND a.entity_id=e.operation_id
        AND a.action=e.event_type AND a.metadata->>'requestId'=e.source_request_id::text) AS valid
      FROM lab_events e WHERE e.user_id=$1 ORDER BY e.created_at DESC,e.id LIMIT 101`,
  },
]

/** Evaluate actual data, never modify it or claim to test unobserved operations. */
export async function runConsistencyChecks(
  db: Database,
  userId: string,
): Promise<ConsistencyReport> {
  return db.transaction(async (tx) => {
    await tx.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
    if (
      !(
        await tx.query("SELECT id FROM users WHERE id=$1 AND status='ACTIVE'", [
          userId,
        ])
      ).rows.length
    )
      throw new LabError(401, "UNAUTHENTICATED")
    const capturedAt = new Date().toISOString(),
      results: ConsistencyResult[] = []
    for (const check of checks) {
      const start = performance.now()
      const { rows } = await tx.query<{
        id: string
        valid: boolean
      }>(check.sql, [userId])
      const sampled = rows.slice(0, rowLimit)
      const invalid = sampled.filter((r) => r.valid !== true)
      results.push({
        id: check.id,
        status: !sampled.length
          ? "SKIPPED"
          : invalid.length
            ? "FAILED"
            : "PASSED",
        observed: sampled.length,
        issueCount: invalid.length,
        issueIds: invalid.slice(0, 20).map((r) => r.id),
        truncated: rows.length > rowLimit,
        durationMs: Math.round(performance.now() - start),
      })
    }
    return {
      runId: randomUUID(),
      capturedAt,
      rowLimit,
      status: results.some((r) => r.status === "FAILED")
        ? "FAILED"
        : results.every((r) => r.status === "SKIPPED")
          ? "NO_DATA"
          : results.some((r) => r.status === "SKIPPED" || r.truncated)
            ? "PASSED_WITH_SKIPS"
            : "PASSED",
      checks: results,
    }
  })
}
