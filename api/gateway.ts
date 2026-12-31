import type { IncomingMessage, ServerResponse } from "node:http"
import { createRemoteGateway } from "../server/remote-gateway.ts"
import { requireQaConfig } from "../server/qa-config.ts"
import { database } from "../server/database.ts"
import { makeHandler, type Endpoint } from "../server/http.ts"

const routes = new Set([
  "/mcp",
  "/authorize",
  "/token",
  "/register",
  "/revoke",
  "/oauth/consent",
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-protected-resource/mcp",
])
const bankRoutes = new Set([
  "auth",
  "accounts",
  "cards",
  "exchange",
  "logs",
  "payments",
  "qa",
  "reset",
  "team",
  "mentor",
  "events",
  "practice",
  "candidate",
  "automation",
  "sql-snapshot",
  "trace",
  "qa-checks",
  "scenarios",
  "transactions",
  "transfers",
])
let handler: ReturnType<typeof createRemoteGateway> | undefined
export default async function gateway(
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    const config = requireQaConfig()
    if (req.headers.host !== new URL(config.origin).host) {
      res.statusCode = 403
      res.end(JSON.stringify({ error: "QA_ORIGIN_REQUIRED" }))
      return
    }
    const parsed = new URL(req.url ?? "/", config.origin)
    const path =
      parsed.pathname === "/api/gateway"
        ? parsed.searchParams.get("_qa_route")
        : parsed.pathname
    if (path?.startsWith("/api/") && bankRoutes.has(path.slice(5))) {
      parsed.searchParams.delete("_qa_route")
      req.url = path + parsed.search
      await makeHandler(path.slice(5) as Endpoint, database, true)(req, res)
      return
    }
    if (
      process.env.FINTEST_ENABLE_REMOTE_MCP !== "true" ||
      !config.redirects.length
    )
      throw new Error("Remote MCP disabled")
    await database.query("SELECT 1")
    if (!path || !routes.has(path)) {
      res.statusCode = 404
      res.end()
      return
    }
    parsed.searchParams.delete("_qa_route")
    req.url = path + parsed.search
    handler ??= createRemoteGateway(
      database,
      config.origin,
      config.redirects,
      true,
    )
    handler(req, res)
  } catch {
    res.statusCode = 503
    res.setHeader("Content-Type", "application/json")
    res.setHeader("Cache-Control", "no-store")
    res.end(JSON.stringify({ error: "QA_REMOTE_MCP_NOT_CONFIGURED" }))
  }
}
