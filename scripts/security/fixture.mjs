// A sealed disposable fixture. No configured database, target URL or caller credentials.
import { createServer } from "node:http"
import { createHash, randomBytes, randomUUID } from "node:crypto"
import { openLocalDatabase } from "../local-db.mjs"
import { makeHandler } from "../../server/http.ts"

const endpoints = ["auth","accounts","transfers","qa","team","mentor"]
const limit = 60
export function assertLocalSecurity(env, args) {
  if (args.length || ["VERCEL","VERCEL_ENV","FINTEST_ENVIRONMENT","DATABASE_URL","DB_URL","NEON_DATABASE_URL"].some(key=>env[key]))
    throw Error("Security lab requires a fresh local disposable database and no target arguments")
}
export async function openSecurityFixture() {
  const pg=await openLocalDatabase()
  const db={query:(sql,params)=>pg.query(sql,params),transaction:fn=>pg.transaction(tx=>fn(tx))}
  const routes = new Map(endpoints.map(name=>["/api/"+name,makeHandler(name,db,false,false)]))
  const capability=randomBytes(32).toString("hex")
  let count=0
  const server=createServer((req,res)=>{
    const handler=routes.get(req.url)
    if (req.headers["x-fintest-security"]!==capability || !handler || !["GET","POST","DELETE"].includes(req.method) || count>=limit) {
      res.writeHead(403);res.end();return
    }
    count++
    void handler(req,res)
  })
  const close=async()=>{server.closeAllConnections();if(server.listening)await new Promise(resolve=>server.close(resolve));await pg.close()}
  try {
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)})
    const origin="http://127.0.0.1:"+server.address().port
    const password="SyntheticSecurity"+randomUUID()
    let observations=[]
    async function request(endpoint, {cookie, body, method=body===undefined?"GET":"POST",expected,foreignOrigin=false}={}) {
      if (!endpoints.includes(endpoint)) throw Error("Unsupported fixture endpoint")
      const response=await fetch(origin+"/api/"+endpoint,{method,redirect:"error",signal:AbortSignal.timeout(5000),headers:{"X-FinTest-Security":capability,...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{"Content-Type":"application/json"}),...(foreignOrigin?{Origin:"https://unrelated.example.test"}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})})
      observations.push({method,path:"/api/"+endpoint,expected,actual:response.status,requestId:response.headers.get("x-request-id")})
      if(response.status!==expected)throw Error("Unexpected HTTP status in disposable fixture")
      const payload=await response.json()
      if (!payload.meta || payload.meta.requestId!==response.headers.get("x-request-id"))throw Error("Request ID mismatch")
      return {data:payload.data,cookie:response.headers.get("set-cookie")?.split(";")[0],cookiePolicy:response.headers.get("set-cookie")?.includes("HttpOnly; SameSite=Strict")??false}
    }
    const register=(email,extra={})=>request("auth",{body:{action:"register",email,password,name:"Synthetic learner",...extra},expected:201})
    const ownerEmail="owner-"+randomUUID()+"@example.test"
    const code=randomBytes(32).toString("hex")
    await pg.query("INSERT INTO qa_invites(code_hash,email,role,expires_at) VALUES($1,$2,'ADMIN',NOW()+INTERVAL '1 hour')",[createHash("sha256").update(code).digest("hex"),ownerEmail])
    const owner=await register(ownerEmail,{inviteCode:code})
    const alice=await register("alice-"+randomUUID()+"@example.test")
    const bob=await register("bob-"+randomUUID()+"@example.test")
    const spoof=await register("role-"+randomUUID()+"@example.test",{role:"ADMIN"})
    const mentorEmail="mentor-"+randomUUID()+"@example.test"
    const invite=await request("team",{cookie:owner.cookie,body:{action:"invite.create",email:mentorEmail,role:"MENTOR"},expected:200})
    const mentor=await register(mentorEmail,{inviteCode:invite.data.code})
    return {owner,alice,bob,mentor,spoof,request,close,observe:()=>{const copy=observations;observations=[];return copy},bank:async()=>{
      const accounts=(await pg.query("SELECT id,balance::text,available_balance::text FROM accounts ORDER BY id")).rows
      const transfers=(await pg.query("SELECT count(*)::int AS n FROM transfers")).rows[0].n
      return JSON.stringify({accounts,transfers})
    },expire:async(cookie)=>pg.query("UPDATE lab_sessions SET expires_at=NOW()-INTERVAL '1 minute' WHERE token_hash=$1",[createHash("sha256").update(cookie.split("=")[1]).digest("hex")])}
  } catch(e) {await close();throw e}
}
