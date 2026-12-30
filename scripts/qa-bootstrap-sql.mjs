// Generate a one-use, transactional bootstrap for an independently verified,
// brand new empty QA resource. No credentials or existing user data required.
import { fileURLToPath } from "node:url"
import { resolve } from "node:path"
import { loadQaMigrations } from "./qa-bootstrap.mjs"
export async function renderQaBootstrapSql(database,instanceId){
  if(!/^[a-zA-Z_][a-zA-Z_0-9]{0,62}$/.test(database)||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(instanceId))throw new Error("INVALID_QA_TARGET")
  const migrations=await loadQaMigrations()
  const body=migrations.map(m=>{
    if(m.content.includes("$fin_qa$"))throw new Error("INVALID_MIGRATION_DELIMITER")
    return m.content+"\nINSERT INTO schema_migrations(id,checksum) VALUES ('"+m.id+"','"+m.checksum+"');"
  }).join("\n")
  return `DO $fin_qa$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('fintest:qa-bootstrap'));
  IF current_database() <> '${database}' THEN RAISE EXCEPTION 'QA_DATABASE_TARGET_MISMATCH'; END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE') THEN RAISE EXCEPTION 'REFUSE_NONEMPTY_UNINITIALIZED_DATABASE'; END IF;
${body}
INSERT INTO qa_deployment_identity(instance_id,environment) VALUES ('${instanceId}','qa');
END
$fin_qa$;`
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  if(process.argv[2]!=="--confirm-empty-qa")throw new Error("Explicit --confirm-empty-qa required")
  console.log(await renderQaBootstrapSql(process.argv[3],process.argv[4]))
}
