// Local, disposable practice environment. No Neon or external funds are used.
import { createServer } from "node:http"
import { readFile, stat } from "node:fs/promises"
import { resolve, sep, extname } from "node:path"
import { fileURLToPath } from "node:url"
import { PGlite } from "@electric-sql/pglite"
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto"
import { makeHandler } from "../server/http.ts"

const pg = new PGlite({extensions:{pgcrypto}})
await pg.waitReady
for(const name of ["0001_create_schema_migrations","0002_create_fintech_schema","0003_create_lab_sessions","0004_create_payment_exchange_lab"]){
  await pg.exec(await readFile(new URL("../database/migrations/"+name+".sql",import.meta.url),"utf8"))
}
const db={query:(sql,params)=>pg.query(sql,params),transaction:fn=>pg.transaction(tx=>fn(tx))}
const routes=new Map(["auth","accounts","transactions","transfers","logs","cards","payments","exchange","scenarios"].map(name=>["/api/"+name,makeHandler(name,db,false,true)]))
const root=resolve(fileURLToPath(new URL("../dist",import.meta.url)))
await stat(root+"/index.html")
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".ico":"image/x-icon"}
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,"http://localhost")
    if(routes.has(url.pathname)) return await routes.get(url.pathname)(req,res)
    if(url.pathname==="/api/health"||url.pathname==="/api/db-health"){
      await pg.query("SELECT 1")
      res.setHeader("Content-Type","application/json")
      return res.end(JSON.stringify({status:"ok",environment:"local-disposable"}))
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
server.listen(Number(process.env.LAB_PORT??4173),"127.0.0.1",()=>console.log("FinTest disposable lab: http://127.0.0.1:"+server.address().port))
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>server.close(()=>void pg.close()))
