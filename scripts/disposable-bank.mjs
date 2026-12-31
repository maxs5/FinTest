// Disposable HTTP/PGlite bank, never a configured workspace or Neon.
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { randomUUID } from "node:crypto"
import { openLocalDatabase } from "./local-db.mjs"
import { makeHandler } from "../server/http.ts"

export async function openDisposableBank() {
  if (process.env.VERCEL || process.env.FINTEST_ENVIRONMENT)
    throw Error("Disposable bank must run outside hosted environments")
  const pg = await openLocalDatabase()
  const db = {query:(sql,params)=>pg.query(sql,params),transaction:fn=>pg.transaction(tx=>fn(tx))}
  const routes = new Map(["auth","accounts","transfers","events","trace","qa","cards","payments","scenarios","logs"].map(name=>["/api/"+name,makeHandler(name,db,false,true)]))
  const server=createServer((req,res)=>{
    const path=new URL(req.url,"http://127.0.0.1").pathname
    if(path==="/api/health"){res.setHeader("Content-Type","application/json");return res.end(JSON.stringify({status:"ok",environment:"local-disposable"}))}
    const handler=routes.get(path)
    if(!handler){res.statusCode=404;return res.end()}
    void handler(req,res)
  })
  let cookie
  const requests=[]
  async function api(path,body,expected=200){
    const start=performance.now()
    const response=await fetch("http://127.0.0.1:"+server.address().port+path,{
      method:body===undefined?"GET":"POST",
      headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{"Content-Type":"application/json"})},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)
    })
    const result=await response.json()
    // Preserve observed HTTP metadata only, never request bodies, cookies or response payloads.
    requests.push({timestamp:new Date().toISOString(),requestId:response.headers.get("x-request-id"),route:path.split("?")[0],method:body===undefined?"GET":"POST",httpStatus:response.status,durationMs:Math.round(performance.now()-start),...(typeof result.error==="string"?{errorCode:result.error}:{})})
    assert.equal(response.status,expected,path)
    if(path==="/api/auth")cookie=response.headers.get("set-cookie").split(";")[0]
    return result
  }
  const close=async()=>{if(server.listening)await new Promise(resolve=>server.close(resolve));await pg.close()}
  try{
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)})
    await api("/api/auth",{action:"register",name:"Disposable learner",email:"lab-"+randomUUID()+"@example.test",password:"SyntheticPassword"+randomUUID()},201)
    return {api,close,requests,port:server.address().port,accountBalances:async()=> (await pg.query("SELECT id,balance::text,available_balance::text FROM accounts ORDER BY id")).rows}
  }catch(e){await close();throw e}
}
