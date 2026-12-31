import { Pool } from "@neondatabase/serverless"

const requiredTables = [
  "users",
  "accounts",
  "transactions",
  "transfers",
  "cards",
  "payments",
  "exchange_rates",
  "notifications",
  "audit_log",
  "lab_sessions",
  "lab_recipients",
  "lab_exchanges",
  "lab_scenarios",
  "qa_requirements","qa_cases","qa_releases","qa_runs","qa_results","qa_bugs",
  "qa_deployment_identity","qa_invites","qa_auth_attempts","qa_oauth_clients","qa_oauth_pending","qa_oauth_codes","qa_oauth_tokens","qa_team_roles","qa_mentor_assignments","qa_mentor_comments","lab_events","lab_event_attempts","qa_practice_progress","qa_practice_calls",
]

function requireDatabaseUrl() {
  const value = process.env.FINTEST_QA_DATABASE_URL?.trim()
  if(process.env.FINTEST_ENVIRONMENT!=="qa"||!process.env.FINTEST_QA_INSTANCE_ID)throw new Error("QA config required")

  if (!value) {
    throw new Error("DATABASE_URL is not configured")
  }

  return value
}

async function verifySchema() {
  const pool = new Pool({
    connectionString: requireDatabaseUrl(),
    max: 1,
  })

  const client = await pool.connect()

  try {
    const identity=await client.query("SELECT instance_id::text,environment FROM qa_deployment_identity WHERE singleton")
    if(identity.rows.length!==1||identity.rows[0].instance_id!==process.env.FINTEST_QA_INSTANCE_ID||identity.rows[0].environment!=="qa")throw new Error("QA identity mismatch")
    const tableResult = await client.query(
      `
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = ANY($1::text[])
        ORDER BY table_name
      `,
      [requiredTables],
    )

    const actualTables = new Set(
      tableResult.rows.map((row) => row.table_name),
    )
    const missingTables = requiredTables.filter(
      (table) => !actualTables.has(table),
    )

    if (missingTables.length > 0) {
      throw new Error(
        `Missing required tables: ${missingTables.join(", ")}`,
      )
    }

    const migrationResult = await client.query(
      `
        SELECT id
        FROM schema_migrations
        WHERE id = ANY($1::text[])
        ORDER BY id
      `,
      [["0001_create_schema_migrations", "0002_create_fintech_schema", "0003_create_lab_sessions","0004_create_payment_exchange_lab","0005_create_qa_workspace","0006_create_qa_access_oauth","0007_create_qa_team","0008_create_lab_events","0009_create_qa_practice"]],
    )

    const appliedMigrations = new Set(
      migrationResult.rows.map((row) => row.id),
    )
    const requiredMigrations = [
      "0001_create_schema_migrations",
      "0002_create_fintech_schema",
      "0003_create_lab_sessions",
      "0004_create_payment_exchange_lab",
      "0005_create_qa_workspace",
      "0006_create_qa_access_oauth",
      "0007_create_qa_team",
      "0008_create_lab_events",
      "0009_create_qa_practice",
    ]
    const missingMigrations = requiredMigrations.filter(
      (migration) => !appliedMigrations.has(migration),
    )

    if (missingMigrations.length > 0) {
      throw new Error(
        `Missing applied migrations: ${missingMigrations.join(", ")}`,
      )
    }

    console.log(
      `Schema verification passed: ${requiredTables.length} fintech tables and migrations 0001-0009 are present.`,
    )
  } finally {
    client.release()
    await pool.end()
  }
}

verifySchema().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Database schema verification failed.",
  )
  process.exitCode = 1
})
