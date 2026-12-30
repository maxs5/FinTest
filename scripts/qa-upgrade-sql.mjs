// Same migration files/checksums as guarded CLI bootstrap. This SQL never
// touches an unmarked database and refuses any unknown or changed history.
import { fileURLToPath } from "node:url"
import { resolve } from "node:path"
import { loadQaMigrations } from "./qa-bootstrap.mjs"
export async function renderQaUpgradeSql(database,instanceId,from){
  if(!/^[a-zA-Z_][a-zA-Z_0-9]{0,62}$/.test(database)||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(instanceId))throw new Error("INVALID_QA_TARGET")
  const migrations=await loadQaMigrations()
  if(!Number.isInteger(from)||from<1||from>=migrations.length)throw new Error("INVALID_APPLIED_PREFIX")
  const prefix=migrations.slice(0,from),pending=migrations.slice(from)
  const matching=prefix.map(m=>"('"+m.id+"','"+m.checksum+"')").join(",")
  const body=pending.map(m=>{
    if(m.content.includes("$fin_qa_upgrade$"))throw new Error("INVALID_MIGRATION_DELIMITER")
    return m.content+"\nINSERT INTO schema_migrations(id,checksum) VALUES ('"+m.id+"','"+m.checksum+"');"
  }).join("\n")
  return `DO $fin_qa_upgrade$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('fintest:qa-bootstrap'));
  IF current_database() <> '${database}' THEN RAISE EXCEPTION 'QA_DATABASE_TARGET_MISMATCH'; END IF;
  IF NOT EXISTS(SELECT 1 FROM qa_deployment_identity WHERE singleton AND environment='qa' AND instance_id='${instanceId}') THEN RAISE EXCEPTION 'QA_DATABASE_IDENTITY_MISMATCH'; END IF;
  IF (SELECT count(*) FROM schema_migrations) <> ${from} OR (SELECT count(*) FROM schema_migrations WHERE (id,checksum) IN (${matching})) <> ${from} THEN RAISE EXCEPTION 'MIGRATION_HISTORY_MISMATCH'; END IF;
${body}
END
$fin_qa_upgrade$;`
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  if(process.argv[2]!=="--confirm-existing-qa")throw new Error("Explicit --confirm-existing-qa required")
  console.log(await renderQaUpgradeSql(process.argv[3],process.argv[4],Number(process.argv[5])))
}
