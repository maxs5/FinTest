import { initSqlSnapshot, executeReadQuery } from "./sql-engine"
import type { Snapshot } from "../../../shared/sql-lab-schema"
type Message = {
  kind: "init"
  snapshot: Snapshot
} | {
  kind: "query"
  sql: string
}
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Message>) => void) | null
  postMessage: (data: unknown) => void
}
let engine: Awaited<ReturnType<typeof initSqlSnapshot>> | null = null
scope.onmessage = (event) => {
  void handle(event.data)
}
async function handle(message: Message) {
  try {
    if (message.kind === "init") {
      if (engine) throw new Error("Snapshot already loaded.")
      engine = await initSqlSnapshot(message.snapshot)
      scope.postMessage({ kind: "ready" })
    } else {
      if (!engine) throw new Error("Load a snapshot first.")
      scope.postMessage({
        kind: "result",
        ...(await executeReadQuery(engine, message.sql)),
      })
    }
  } catch (e) {
    scope.postMessage({
      kind: "error",
      message: e instanceof Error ? e.message : String(e),
    })
  }
}
