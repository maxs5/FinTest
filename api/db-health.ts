import { database } from "../server/database.ts"
import type { IncomingMessage, ServerResponse } from "node:http"
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  res.setHeader("Content-Type", "application/json")
  res.setHeader("Cache-Control", "no-store")
  if (req.method !== "GET") {
    res.statusCode = 405
    res.setHeader("Allow", "GET")
    res.end(JSON.stringify({ error: "METHOD_NOT_ALLOWED" }))
    return
  }
  try {
    await database.query("SELECT 1")
    res.statusCode = 200
    res.end(
      JSON.stringify({
        status: "ok",
        environment: "qa",
        database: "postgresql",
      }),
    )
  } catch {
    res.statusCode = 503
    res.end(JSON.stringify({ error: "QA_DATABASE_UNAVAILABLE" }))
  }
}
