import { randomBytes,createHash } from "node:crypto"
import { database } from "../server/database.ts"
const owner=process.argv[3]==="--bootstrap-owner"
const email=process.argv[2]?.trim().toLowerCase()
if(!email||!/^[a-z0-9._+-]+@[a-z0-9.-]+\.test$/.test(email)||email.length>120)throw new Error("Use an invented .test learner email")
const code=randomBytes(32).toString("hex")
await database.transaction(async tx=>{
  if(owner){
    await tx.query("SELECT pg_advisory_xact_lock(hashtext('fintest:owner-invite'))")
    const existing=await tx.query("SELECT user_id FROM qa_team_roles WHERE role='ADMIN'")
    const invitation=await tx.query("SELECT id FROM qa_invites WHERE role='ADMIN' AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>NOW()")
    if(existing.rows.length||invitation.rows.length)throw new Error("Owner already exists or has active bootstrap invite")
  }
  await tx.query("INSERT INTO qa_invites(code_hash,email,role,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '48 hours')",[createHash("sha256").update(code).digest("hex"),email,owner?"ADMIN":"LEARNER"])
})
console.log("One-time invitation for "+email+" (48 hours): "+code)
