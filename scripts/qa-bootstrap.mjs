// Explicit setup only. Never run on the existing production connection.
import { Pool } from "@neondatabase/serverless"
import { createHash } from "node:crypto"
import { readdir,readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { resolve } from "node:path"
import { requireQaConfig } from "../server/qa-config.ts"
export async function loadQaMigrations(){
  const dir=new URL("../database/migrations/",import.meta.url)
  const names=(await readdir(dir)).filter(n=>/^\d{4}_[a-z0-9_-]+\.sql$/.test(n)).sort()
  if(new Set(names.map(n=>n.slice(0,4))).size!==names.length||names[0]!=="0001_create_schema_migrations.sql")throw new Error("INVALID_MIGRATION_SEQUENCE")
  return Promise.all(names.map(async name=>{const content=await readFile(new URL(name,dir),"utf8");return {id:name.slice(0,-4),content,checksum:createHash("sha256").update(content).digest("hex")}}))
}
export async function initializeQaSchema(client,config){
  const migrations=await loadQaMigrations()
  const {rows:tables}=await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'")
  const hasIdentity=tables.some(t=>t.table_name==="qa_deployment_identity")
  if(hasIdentity){
    const {rows}=await client.query("SELECT instance_id::text,environment FROM qa_deployment_identity WHERE singleton")
    if(rows.length!==1||rows[0].instance_id!==config.instanceId||rows[0].environment!=="qa")throw new Error("QA_DATABASE_IDENTITY_MISMATCH")
  }else if(tables.length)throw new Error("REFUSE_NONEMPTY_UNINITIALIZED_DATABASE")
  const applied=hasIdentity?new Map((await client.query("SELECT id,checksum FROM schema_migrations")).rows.map(r=>[r.id,r.checksum])):new Map()
  let gap=false
  for(const m of migrations){if(!applied.has(m.id)){gap=true;continue}if(gap||applied.get(m.id)!==m.checksum)throw new Error("MIGRATION_HISTORY_MISMATCH")}
  if([...applied.keys()].some(id=>!migrations.some(m=>m.id===id)))throw new Error("UNKNOWN_APPLIED_MIGRATION")
  for(const m of migrations){if(applied.has(m.id))continue;await (typeof client.exec==="function"?client.exec(m.content):client.query(m.content));await client.query("INSERT INTO schema_migrations(id,checksum) VALUES($1,$2)",[m.id,m.checksum])}
  if(!hasIdentity)await client.query("INSERT INTO qa_deployment_identity(instance_id,environment) VALUES($1,'qa')",[config.instanceId])
  return migrations.length
}
if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const config=requireQaConfig()
  if(process.argv[2]!=="--confirm-empty-qa")throw new Error("Explicit --confirm-empty-qa required")
  const pool=new Pool({connectionString:config.url,max:1}),client=await pool.connect()
  try{await client.query("BEGIN");await client.query("SELECT pg_advisory_xact_lock(hashtext('fintest:qa-bootstrap'))")
    const {rows}=await client.query("SELECT current_database() AS db")
    if(rows[0].db!==config.database)throw new Error("QA_DATABASE_TARGET_MISMATCH")
    const n=await initializeQaSchema(client,config);await client.query("COMMIT");console.log("Verified QA instance, "+n+" migrations.")
  }catch(e){await client.query("ROLLBACK");throw e}finally{client.release();await pool.end()}
}
