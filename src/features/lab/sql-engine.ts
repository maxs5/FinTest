import { PGlite } from "@electric-sql/pglite"
import {
  sqlTables,
  type Snapshot,
  type SqlTableName,
} from "../../../shared/sql-lab-schema"

export async function initSqlSnapshot(snapshot: Snapshot) {
  const db = new PGlite()
  try {
    await db.waitReady
    for (const table of Object.keys(sqlTables) as SqlTableName[]) {
      // Table names and types are fixed in our source, never taken from user SQL.
      await db.exec("CREATE TABLE " + table + " (" + sqlTables[table] + ")")
      await db.query(
        "INSERT INTO " +
          table +
          " SELECT * FROM jsonb_populate_recordset(NULL::" +
          table +
          ", $1::jsonb)",
        [JSON.stringify(snapshot.tables[table])],
      )
    }
    return db
  } catch (error) {
    await db.close()
    throw error
  }
}
export async function executeReadQuery(db: PGlite, input: string) {
  const query = input.trim().replace(/;\s*$/, "")
  if (!query || query.length > 4000 || !/^(SELECT|WITH)\b/i.test(query))
    throw new Error("Enter one SELECT or WITH query (up to 4000 characters).")
  return db.transaction(async (tx) => {
    await tx.query("SET TRANSACTION READ ONLY")
    await tx.query("SET LOCAL statement_timeout='3s'")
    // Wrapping enforces a single SELECT statement and bounded returned rows.
    // The real security boundary is the local in-memory database: no credentials or connection to Neon.
    const result = await tx.query<unknown[]>(
      "SELECT * FROM (" + query + "\n) AS lab_result LIMIT 201",
      [],
      { rowMode: "array" },
    )
    if (result.fields.length > 40)
      throw new Error("Limit result to 40 columns.")
    return {
      columns: result.fields.map((f) => f.name),
      rows: result.rows.slice(0, 200),
      truncated: result.rows.length > 200,
    }
  })
}
