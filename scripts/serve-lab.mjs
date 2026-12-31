// Local practice environment; in-memory by default, explicit --workspace persists synthetic data.
import { createServer } from "node:http"
import { readFile, stat, open } from "node:fs/promises"
import { resolve, sep, extname } from "node:path"
import { fileURLToPath } from "node:url"
import { unlinkSync } from "node:fs"
import { openLocalDatabase } from "./local-db.mjs"
import { buildIdentity } from "../server/build-identity.ts"
import { makeHandler } from "../server/http.ts"

const persistent=process.argv.includes("--workspace")
const dataDir=persistent?fileURLToPath(new URL("../.fintest-local-data",import.meta.url)):undefined
if(dataDir){
  const lockPath=dataDir+".lock"
  const lock=await open(lockPath,"wx")
  await lock.writeFile(String(process.pid))
  await lock.close()
  process.once("exit",()=>{try{unlinkSync(lockPath)}catch{}})
}
const pg=await openLocalDatabase(dataDir)
// Local disposable browser-suite fixture only. The hosted API never reads this flag.
if(process.argv.includes("--e2e-team")){
  if(persistent||process.env.VERCEL||process.env.FINTEST_ENVIRONMENT)throw new Error("E2E team fixture is local disposable only")
  const hash=process.env.FINTEST_E2E_OWNER_INVITE_HASH
  if(!/^[a-f0-9]{64}$/.test(hash??""))throw new Error("Missing test-only invitation hash")
  await pg.query("INSERT INTO qa_invites(code_hash,email,role,expires_at) VALUES($1,'browser-owner@example.test','ADMIN',NOW()+INTERVAL '15 minutes')",[hash])
}
const mode=persistent?"local-workspace":"local-disposable"
const db={query:(sql,params)=>pg.query(sql,params),transaction:fn=>pg.transaction(tx=>fn(tx))}
const routes=new Map(["auth","accounts","transactions","transfers","logs","cards","payments","exchange","scenarios","qa","reset","team","mentor","events","practice","sql-snapshot","trace","qa-checks","candidate","automation"].map(name=>["/api/"+name,makeHandler(name,db,false,true)]))
const root=resolve(fileURLToPath(new URL("../dist",import.meta.url)))
await stat(root+"/index.html")
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".wasm":"application/wasm",".data":"application/octet-stream",".svg":"image/svg+xml",".png":"image/png",".ico":"image/x-icon"}
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,"http://localhost")
    if(routes.has(url.pathname)) return await routes.get(url.pathname)(req,res)
    if(url.pathname==="/api/health"||url.pathname==="/api/db-health"){
      await pg.query("SELECT 1")
      res.setHeader("Content-Type","application/json")
      return res.end(JSON.stringify({status:"ok",environment:mode,build:buildIdentity()}))
    }
    if(url.pathname.startsWith("/api/")){res.statusCode=404;return res.end("Not found")}
    if(req.method!=="GET"&&req.method!=="HEAD"){res.statusCode=405;return res.end()}
    const pathname=decodeURIComponent(url.pathname)
    const file=resolve(root,"."+pathname)
    if(file!==root&&!file.startsWith(root+sep)){res.statusCode=403;return res.end()}
    const path=pathname==="/"?root+"/index.html":file
    const flag=await stat(path).catch(()=>null)
    if(!flag?.isFile()){res.statusCode=404;return res.end("Not found")}
    res.setHeader("Content-Type",types[extname(path)]??"application/octet-stream")
    res.end(req.method==="HEAD"?undefined:await readFile(path))
  }catch{res.statusCode=500;res.end("Local lab error")}
})
server.listen(Number(process.env.LAB_PORT??4173),"127.0.0.1",()=>console.log("FinTest "+mode+": http://127.0.0.1:"+server.address().port))
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>server.close(()=>void pg.close()))
