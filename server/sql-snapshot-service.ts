import { LabError, type Database } from "./lab-service.ts"
import type { Snapshot, SqlTableName } from "../shared/sql-lab-schema.ts"

const rowLimit = 100
// A recipient belongs to a synthetic user's bank, not a real other learner.
// Every query below includes the user scope, and selects only teaching columns.
const accountScope =
  "(a.user_id=$1 OR EXISTS(SELECT 1 FROM lab_recipients r WHERE r.user_id=$1 AND r.account_id=a.id))"
const queries: Record<SqlTableName, string> = {
  accounts:
    "SELECT a.id,CASE WHEN a.user_id=$1 THEN 'OWN' ELSE 'RECIPIENT' END AS account_role,a.currency,a.balance::text,a.available_balance::text,a.status FROM accounts a WHERE " +
    accountScope +
    " ORDER BY a.id",
  transactions:
    "SELECT t.id,t.account_id,t.type,t.status,t.direction,t.amount::text,t.currency,t.balance_after::text,t.reference,t.created_at FROM transactions t JOIN accounts a ON a.id=t.account_id WHERE " +
    accountScope +
    " ORDER BY t.created_at DESC,t.id",
  transfers:
    "SELECT t.id,t.source_account_id,t.destination_account_id,t.amount::text,t.currency,t.status,t.created_at FROM transfers t JOIN accounts a ON a.id=t.source_account_id WHERE a.user_id=$1 ORDER BY t.created_at DESC,t.id",
  events:
    "SELECT id,event_type,operation_id,source_request_id,status,attempts,created_at FROM lab_events WHERE user_id=$1 ORDER BY created_at DESC,id",
  audit_logs:
    "SELECT id,action,entity_type,entity_id,metadata->>'requestId' AS request_id,metadata->>'sourceRequestId' AS source_request_id,created_at FROM audit_log WHERE user_id=$1 AND entity_type IN ('transfer','payment','exchange','event','account','card') ORDER BY created_at DESC,id",
  practice_calls:
    "SELECT task_key,generation,request_id,amount,idempotency_key,http_status,response,created_at FROM qa_practice_calls WHERE user_id=$1 ORDER BY created_at DESC,request_id",
}
export async function sqlSnapshot(
  db: Database,
  userId: string,
): Promise<Snapshot> {
  return db.transaction(async (tx) => {
    await tx.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
    const user = await tx.query(
      "SELECT id FROM users WHERE id=$1 AND status='ACTIVE'",
      [userId],
    )
    if (!user.rows.length) throw new LabError(401, "UNAUTHENTICATED")
    const tables = {} as Snapshot["tables"],
      truncated: SqlTableName[] = []
    const capturedAt = new Date().toISOString()
    for (const table of Object.keys(queries) as SqlTableName[]) {
      const { rows } = await tx.query(
        queries[table] + " LIMIT " + (rowLimit + 1),
        [userId],
      )
      if (rows.length > rowLimit) truncated.push(table)
      tables[table] = rows.slice(0, rowLimit)
    }
    return { capturedAt, rowLimit, tables, truncated }
  })
}
