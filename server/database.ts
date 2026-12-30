import { Pool } from "@neondatabase/serverless"
import { requireDatabaseUrl } from "../api/config.ts"
import type { Database, Queryable, Row } from "./lab-service.ts"

let pool: Pool | undefined
function getPool() {
  pool ??= new Pool({ connectionString: requireDatabaseUrl(), max: 2 })
  return pool
}
export const database: Database = {
  async query<T extends Row,>(sql: string, params?: unknown[]) {
    const result = await getPool().query(sql, params)
    return { rows: result.rows as T[] }
  },
  async transaction<T,>(fn: (db: Queryable) => Promise<T>) {
    const client = await getPool().connect()
    try {
      await client.query("BEGIN")
      const result = await fn({
        async query<R extends Row,>(sql: string, params?: unknown[]) {
          const result = await client.query(sql, params)
          return { rows: result.rows as R[] }
        },
      })
      await client.query("COMMIT")
      return result
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  },
}
