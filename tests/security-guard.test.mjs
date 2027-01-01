import test from "node:test"
import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {readFile} from "node:fs/promises"

test("SEC-GUARD-01: direct runner refuses hosted/configured DB and caller target before initialization",()=>{
 const env={PATH:process.env.PATH??"",HOME:process.env.HOME??"",NODE_NO_WARNINGS:"1"}
 for(const [extra,configured] of [[["https://example.test"],{}],[[],{VERCEL:"1"}],[[],{DATABASE_URL:"configured"}],[[],{DB_URL:"configured"}]]){
  const run=spawnSync(process.execPath,["--experimental-transform-types","scripts/security-lab.mjs",...extra],{env:{...env,...configured},encoding:"utf8",timeout:15000})
  assert.equal(run.status,1)
  const report=JSON.parse(run.stdout)
  assert.equal(report.status,"failed")
  assert.equal(report.checks.length,0)
  assert.match(report.runnerError,/fresh local disposable database/)
 }
})
test("SEC-GUARD-02: bounded local-only execution; no hosted route",async()=>{
 const fixture=await readFile("scripts/security/fixture.mjs","utf8")
 const vercel=await readFile("vercel.json","utf8")
 assert.match(fixture,/openLocalDatabase\(\)/)
 assert.match(fixture,/server\.listen\(0,"127\.0\.0\.1"/)
 assert.match(fixture,/const limit = 60/)
 assert.match(fixture,/count>=limit/)
 assert.match(fixture,/redirect:"error"/)
 assert.doesNotMatch(vercel,/security-lab/)
})
