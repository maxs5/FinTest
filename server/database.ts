import { Pool } from "@neondatabase/serverless"
import { requireQaConfig } from "./qa-config.ts"
import type { Database, Queryable, Row } from "./lab-service.ts"

let poolPromise: Promise<Pool> | undefined
async function configuredPool() {
  const config = requireQaConfig()
  const pool = new Pool({ connectionString: config.url, max: 2 })
  try {
    const result = await pool.query(
      "SELECT instance_id::text,environment,current_database() AS db FROM qa_deployment_identity WHERE singleton",
    )
    const row = result.rows[0]
    if (
      result.rows.length !== 1 ||
      row.instance_id !== config.instanceId ||
      row.environment !== "qa" ||
      row.db !== config.database
    )
      throw new Error("QA_DATABASE_IDENTITY_MISMATCH")
    return pool
  } catch (e) {
    await pool.end()
    throw e
  }
}
function getPool() {
  poolPromise ??= configuredPool().catch((e) => {
    poolPromise = undefined
    throw e
  })
  return poolPromise
}
export const database: Database = {
  async query<T extends Row,>(sql: string, params?: unknown[]) {
    const result = await (await getPool()).query(sql, params)
    return { rows: result.rows as T[] }
  },
  async transaction<T,>(fn: (db: Queryable) => Promise<T>) {
    const client = await (await getPool()).connect()
    try {
      await client.query("BEGIN")
      const result = await fn({
        async query<R extends Row,>(sql: string, params?: unknown[]) {
          const r = await client.query(sql, params)
          return { rows: r.rows as R[] }
        },
      })
      await client.query("COMMIT")
      return result
    } catch (e) {
      await client.query("ROLLBACK")
      throw e
    } finally {
      client.release()
    }
  },
}
