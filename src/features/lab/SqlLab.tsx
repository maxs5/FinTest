import { useTranslation } from "../../i18n/Language"
import { useEffect, useRef, useState } from "react"
import {
  Badge,
  Button,
  Card,
  inputClass,
  PageHeader,
} from "../../components/ui"
import {
  sqlExamples,
  sqlTables,
  type Snapshot,
} from "../../../shared/sql-lab-schema"
import { api } from "./client"

type QueryResult = {
  columns: string[]
  rows: unknown[][]
  truncated: boolean
}
type WorkerMessage = { kind: "ready" } | { kind: "result" } & QueryResult | {
  kind: "error"
  message: string
}
type SnapshotInfo = {
  capturedAt: string
  rowLimit: number
  truncated: string[]
  counts: Record<string, number>
}
const display = (value: unknown) =>
  value === null
    ? "NULL"
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value)
export function SqlLab() {
  const tr = useTranslation()

  const [sql, setSql] = useState(sqlExamples[0].sql)
  const [info, setInfo] = useState<SnapshotInfo | null>(null)
  const [result, setResult] = useState<QueryResult | null>(null)
  const [status, setStatus] =
    useState<"idle" | "loading" | "ready" | "running">("idle")
  const [error, setError] = useState("")
  const worker = useRef<Worker | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sequence = useRef(0)
  const abort = useRef<AbortController | null>(null)
  function stop() {
    sequence.current += 1
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    abort.current?.abort()
    abort.current = null
    worker.current?.terminate()
    worker.current = null
  }
  useEffect(
    () => () => {
      stop()
    },
    [],
  )
  function deadline(ms: number) {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      stop()
      setStatus("idle")
      setInfo(null)
      setResult(null)
      setError("SQL worker timed out. Refresh the snapshot to continue.")
    }, ms)
  }
  async function load() {
    stop()
    const seq = sequence.current
    setError("")
    setResult(null)
    setInfo(null)
    setStatus("loading")
    const controller = new AbortController()
    abort.current = controller
    deadline(30000)
    try {
      const snapshot = await api<Snapshot>("/api/sql-snapshot", {
        signal: controller.signal,
      })
      if (sequence.current !== seq) return
      setInfo({
        capturedAt: snapshot.capturedAt,
        rowLimit: snapshot.rowLimit,
        truncated: snapshot.truncated,
        counts: Object.fromEntries(
          Object.entries(snapshot.tables).map(([name, rows]) => [
            name,
            rows.length,
          ]),
        ),
      })
      const current = new Worker(new URL("./sql-worker.ts", import.meta.url), {
        type: "module",
      })
      worker.current = current
      let initialized = false
      current.onmessage = (event: MessageEvent<WorkerMessage>) => {
        if (sequence.current !== seq) return
        if (timer.current !== null) clearTimeout(timer.current)
        timer.current = null
        const msg = event.data
        if (msg.kind === "ready") {
          initialized = true
          setStatus("ready")
        } else if (msg.kind === "result") {
          setResult(msg)
          setStatus("ready")
        } else {
          setError(msg.message)
          if (!initialized) {
            stop()
            setInfo(null)
            setStatus("idle")
          } else setStatus("ready")
        }
      }
      current.onerror = () => {
        if (sequence.current === seq) {
          stop()
          setStatus("idle")
          setInfo(null)
          setError(
            "Could not initialize SQL worker. Try refreshing the snapshot.",
          )
        }
      }
      current.postMessage({ kind: "init", snapshot })
    } catch (e) {
      if (sequence.current !== seq) return
      stop()
      setStatus("idle")
      setInfo(null)
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  function run() {
    if (!worker.current || status !== "ready") return
    setResult(null)
    setError("")
    setStatus("running")
    deadline(8000)
    worker.current.postMessage({ kind: "query", sql })
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tr("Developer tools")}
        title={tr("SQL Lab")}
        description={tr(
          "Run real PostgreSQL SELECT queries in a private, in-memory browser database. Your own training balances, ledger, events and candidate evidence are captured from FinTest; SQL never reaches the cloud database.",
        )}
        actions={
          <Button
            onClick={() => void load()}
            disabled={status === "loading" || status === "running"}
          >
            {info ? tr("Refresh snapshot") : tr("Load snapshot")}
          </Button>
        }
      />
      <Card className="p-4">
        <div className="flex flex-wrap gap-2">
          <Badge tone={status === "ready" ? "success" : "neutral"}>
            {status === "ready"
              ? tr("Snapshot ready")
              : status === "loading"
                ? tr("Loading PostgreSQL")
                : status === "running"
                  ? tr("Running SQL")
                  : tr("No snapshot loaded")}
          </Badge>
          <Badge tone="info">{tr("Read-only · local browser")}</Badge>
          {info && (
            <Badge>
              {tr("Captured")} {new Date(info.capturedAt).toLocaleString()}
            </Badge>
          )}
        </div>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "The snapshot is not a live DB connection. Refresh after a bank operation. Up to 100 newest records per table; credentials and other workspaces are excluded. Queries are limited to one SELECT / WITH statement and 200 displayed rows.",
          )}
        </p>
        {info?.truncated.length ? (
          <p role="status" className="mt-2 text-sm text-danger">
            {tr("Partial data:")} {info.truncated.join(", ")}
            {tr(". Do not treat totals as complete history.")}
          </p>
        ) : null}
      </Card>
      <div className="grid gap-4 xl:grid-cols-[minmax(240px,0.7fr)_minmax(0,1.6fr)]">
        <Card className="p-4">
          <h2 className="font-semibold">{tr("Teaching schema")}</h2>
          <p className="mt-1 text-xs text-muted">
            {tr("Select a table to see its fields.")}
          </p>
          <div className="mt-3 space-y-2">
            {Object.entries(sqlTables).map(([table, fields]) => (
              <details
                key={table}
                className="rounded-xl border border-line p-3"
              >
                <summary className="cursor-pointer text-sm font-semibold">
                  {table}
                  {info ? " · " + info.counts[table] + tr(" rows") : ""}
                </summary>
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  {fields.split(/, (?=[a-z_]+ )/).map((field) => (
                    <li key={field}>{field}</li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </Card>
        <div className="min-w-0 space-y-4">
          <Card className="p-5">
            <h2 className="font-semibold">{tr("Query editor")}</h2>
            <div className="my-3 flex flex-wrap gap-2">
              {sqlExamples.map((x) => (
                <Button
                  key={tr(x.title)}
                  variant="secondary"
                  disabled={status === "running"}
                  onClick={() => setSql(x.sql)}
                >
                  {tr(x.title)}
                </Button>
              ))}
            </div>
            <textarea
              aria-label={tr("SQL query")}
              className={inputClass + " min-h-44 w-full font-mono text-sm"}
              maxLength={4000}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              spellCheck={false}
            />
            <Button
              className="mt-3"
              onClick={run}
              disabled={status !== "ready" || !sql.trim()}
            >
              {tr("Run query")}
            </Button>
            {error && (
              <p
                role="alert"
                className="mt-3 break-words rounded-xl bg-danger-soft p-3 text-sm text-danger"
              >
                {tr(error)}
              </p>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="font-semibold">{tr("Query result")}</h2>
            {!result ? (
              <p className="mt-2 text-sm text-muted">
                {tr("Results will appear here.")}
              </p>
            ) : (
              <>
                <p role="status" className="my-2 text-sm text-muted">
                  {result.rows.length} {tr("row(s)")}
                  {result.truncated ? tr(" · first 200 only") : ""}
                </p>
                <div className="max-h-[30rem] overflow-auto">
                  <table
                    aria-label={tr("SQL result")}
                    className="w-full border-collapse text-left text-sm"
                  >
                    <thead>
                      <tr>
                        {result.columns.map((name, i) => (
                          <th
                            key={name + i}
                            className="sticky top-0 border border-line bg-canvas p-2"
                          >
                            {name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((row, i) => (
                        <tr key={i}>
                          {row.map((value, j) => (
                            <td
                              key={j}
                              className="max-w-sm break-all border border-line p-2 font-mono text-xs"
                            >
                              {display(value)?.slice(0, 1500)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
