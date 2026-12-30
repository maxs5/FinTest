import { randomBytes,createHash } from "node:crypto"
import { database } from "../server/database.ts"
const email=process.argv[2]?.trim().toLowerCase()
if(!email||!/^[a-z0-9._+-]+@[a-z0-9.-]+\.test$/.test(email)||email.length>120)throw new Error("Use an invented .test learner email")
const code=randomBytes(32).toString("hex")
await database.query("INSERT INTO qa_invites(code_hash,email,expires_at) VALUES($1,$2,NOW()+INTERVAL '48 hours')",[createHash("sha256").update(code).digest("hex"),email])
console.log("One-time invitation for "+email+" (48 hours): "+code)
