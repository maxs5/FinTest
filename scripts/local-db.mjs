import { createHash } from "node:crypto"
import { readFile, readdir } from "node:fs/promises"
import { PGlite } from "@electric-sql/pglite"
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto"

export async function openLocalDatabase(directory) {
  const pg=directory?new PGlite(directory,{extensions:{pgcrypto}}):new PGlite({extensions:{pgcrypto}})
  try {
    await pg.waitReady
    const dir=new URL("../database/migrations/",import.meta.url)
    const names=(await readdir(dir)).filter(name=>/^\d{4}_[a-z0-9_-]+\.sql$/.test(name)).sort()
    if(new Set(names.map(n=>n.slice(0,4))).size!==names.length) throw new Error("Duplicate migration number")
    if(names[0]!=="0001_create_schema_migrations.sql") throw new Error("Missing schema migration baseline")
    const initial=await pg.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS present")
    const recorded=initial.rows[0].present?await pg.query("SELECT id,checksum FROM schema_migrations"):{rows:[]}
    const applied=new Map(recorded.rows.map(row=>[row.id,row.checksum]))
    if([...applied.keys()].some(id=>!names.includes(id+".sql")))throw new Error("Unknown applied migration; do not downgrade local workspace")
    const migrations=await Promise.all(names.map(async name=>{
      const sql=await readFile(new URL(name,dir),"utf8")
      return {id:name.slice(0,-4),sql,checksum:createHash("sha256").update(sql).digest("hex")}
    }))
    // Verify the complete applied prefix before applying any new SQL.
    let gap=false
    for(const migration of migrations){
      const prior=applied.get(migration.id)
      if(prior===undefined){gap=true;continue}
      if(gap||prior!==migration.checksum)throw new Error("Migration history mismatch: "+migration.id)
    }
    for(const migration of migrations){
      if(applied.has(migration.id))continue
      await pg.transaction(async tx=>{
        await tx.exec(migration.sql)
        await tx.query("INSERT INTO schema_migrations(id,checksum) VALUES($1,$2)",[migration.id,migration.checksum])
      })
    }
    return pg
  }catch(e){await pg.close();throw e}
}
