import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp,rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { openLocalDatabase } from "../scripts/local-db.mjs"
import { createLabService } from "../server/lab-service.ts"
import { createQaService } from "../server/qa-service.ts"
import { randomUUID } from "node:crypto"
test("PERSIST-01: synthetic QA workspace survives reopen; migration prefix is not replayed",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"fintest-workspace-"))
  let pg
  const adapt=(db)=>({query:(sql,params)=>db.query(sql,params),transaction:fn=>db.transaction(tx=>fn(tx))})
  try{
    pg=await openLocalDatabase(dir)
    const lab=createLabService(adapt(pg))
    const session=await lab.register({email:"persist@example.test",password:"FakePassword123",name:"Persistent"})
    const qa=createQaService(adapt(pg))
    const req=await qa.write(session.user.id,{action:"requirement.create",title:"Stored requirement",specification:"Survives restart"},randomUUID())
    const before=(await pg.query("SELECT id,checksum FROM schema_migrations ORDER BY id")).rows
    assert.equal(before.length,6)
    await pg.close();pg=undefined
    pg=await openLocalDatabase(dir)
    const after=(await pg.query("SELECT id,checksum FROM schema_migrations ORDER BY id")).rows
    assert.deepEqual(after,before)
    const result=await createQaService(adapt(pg)).workspace(session.user.id)
    assert.equal(result.requirements[0].id,req.id)
    await pg.close();pg=undefined
  }finally{if(pg)await pg.close();await rm(dir,{recursive:true,force:true})}
})
