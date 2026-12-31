// These are deliberately limited teaching projections, not production schema.
export const sqlTables = {
  accounts:
    "id uuid, account_role text, currency text, balance numeric(20,8), available_balance numeric(20,8), status text",
  transactions:
    "id uuid, account_id uuid, type text, status text, direction text, amount numeric(20,8), currency text, balance_after numeric(20,8), reference text, created_at timestamptz",
  transfers:
    "id uuid, source_account_id uuid, destination_account_id uuid, amount numeric(20,8), currency text, status text, created_at timestamptz",
  events:
    "id uuid, event_type text, operation_id uuid, source_request_id uuid, status text, attempts integer, created_at timestamptz",
  audit_logs:
    "id uuid, action text, entity_type text, entity_id uuid, request_id text, source_request_id text, created_at timestamptz",
  practice_calls:
    "task_key text, generation integer, request_id uuid, amount text, idempotency_key text, http_status integer, response jsonb, created_at timestamptz",
} as const
export type SqlTableName = keyof typeof sqlTables
export type Snapshot = {
  capturedAt: string
  rowLimit: number
  tables: Record<SqlTableName, Record<string, unknown>[]>
  truncated: SqlTableName[]
}
export const sqlExamples = [
  {
    title: "Balances by currency",
    sql: "SELECT account_role, currency, balance\nFROM accounts ORDER BY currency, account_role;",
  },
  {
    title: "Reconcile transfer ledger",
    sql: "SELECT t.id, t.amount, SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END) AS debited,\n       SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE 0 END) AS credited\nFROM transfers t JOIN transactions l ON l.reference = t.id::text\nGROUP BY t.id, t.amount;",
  },
  {
    title: "Event correlation",
    sql: "SELECT e.event_type, e.status, a.action, a.request_id\nFROM events e LEFT JOIN audit_logs a ON a.request_id = e.source_request_id::text OR a.source_request_id = e.source_request_id::text\nORDER BY e.created_at DESC;",
  },
  {
    title: "Candidate HTTP evidence",
    sql: "SELECT task_key, idempotency_key, COUNT(*) AS requests,\n       MIN((response->>'balance')::numeric) AS lowest_balance\nFROM practice_calls WHERE http_status IN (200, 201)\nGROUP BY task_key, idempotency_key;",
  },
]
