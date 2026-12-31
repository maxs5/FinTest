import { useEffect, useRef, useState } from "react"
import {
  Badge,
  Button,
  Card,
  inputClass,
  PageHeader,
} from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import { api } from "./client"

const sections = [
  ["operations", "Bank operations"],
  ["ledger", "Ledger evidence"],
  ["events", "Outbox events"],
  ["attempts", "Consumer attempts"],
  ["notifications", "Notification evidence"],
  ["audits", "Audit evidence"],
  ["practice", "Candidate requests"],
  ["qa", "Linked QA records"],
] as const
type Section = typeof sections[number][0]
type Trace = {
  requestId: string
  sourceRequestId: string
  relatedRequestIds: string[]
  evidenceStatus: "FOUND" | "DECLARED_ONLY" | "NOT_FOUND"
  operationReferenceCount: number
  truncated: string[]
} & Record<Section, Record<string, unknown>[]>
const heading = (section: Section, row: Record<string, unknown>) =>
  String(
    row.action ??
      row.event_type ??
      row.kind ??
      row.direction ??
      row.title ??
      row.result_title ??
      (section === "practice" ? "HTTP " + row.http_status : "") +
        (section === "practice" ? " · " + row.task_key : ""),
  )
const summaryText = (section: Section, row: Record<string, unknown>) => {
  const parts = [heading(section, row)]
  if (row.amount !== undefined)
    parts.push(
      String(row.amount) +
        (row.currency !== undefined ? " " + String(row.currency) : ""),
    )
  const status = row.status ?? row.result_status ?? row.bug_status
  if (status !== undefined && status !== null) parts.push(String(status))
  return parts.filter(Boolean).join(" · ")
}
const fromHash = () =>
  new URLSearchParams(window.location.hash.split("?")[1] ?? "").get(
    "requestId",
  ) ?? ""
export function TraceExplorer() {
  const tr = useTranslation()
  const [requestId, setRequestId] = useState(fromHash)
  const [data, setData] = useState<Trace | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const controller = useRef<AbortController | null>(null)
  async function lookup(value: string) {
    const id = value.trim()
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setBusy(true)
    setError("")
    setData(null)
    try {
      const trace = await api<Trace>(
        "/api/trace?requestId=" + encodeURIComponent(id),
        { signal: current.signal },
      )
      if (!current.signal.aborted) setData(trace)
    } catch (e) {
      if (!current.signal.aborted)
        setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (!current.signal.aborted) setBusy(false)
    }
  }
  useEffect(() => {
    function handle() {
      const id = fromHash()
      if (id) {
        setRequestId(id)
        void lookup(id)
      }
    }
    handle()
    window.addEventListener("hashchange", handle)
    return () => {
      window.removeEventListener("hashchange", handle)
      controller.current?.abort()
    }
  }, [])
  function download() {
    if (!data) return
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "fintest-trace-" + data.requestId + ".json"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tr("Backend QA")}
        title={tr("Request trace")}
        description={tr(
          "Find persisted bank, event, audit, candidate and QA evidence by the same request ID. Consumer requests resolve to their original bank request.",
        )}
        actions={
          data ? (
            <Button variant="secondary" onClick={download}>
              {tr("Download evidence JSON")}
            </Button>
          ) : null
        }
      />
      <Card className="p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void lookup(requestId)
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="min-w-0 flex-1 text-sm font-semibold">
            {tr("Request ID")}
            <input
              aria-label={tr("Request ID")}
              value={requestId}
              onChange={(e) => setRequestId(e.target.value)}
              placeholder="UUID"
              className={inputClass + " mt-1 w-full"}
              required
              maxLength={36}
            />
          </label>
          <Button type="submit" disabled={busy || !requestId.trim()}>
            {busy ? tr("Searching evidence…") : tr("Find trace")}
          </Button>
        </form>
        <p className="mt-3 text-xs text-muted">
          {tr(
            "Use the X-Request-ID from DevTools, API playground, Audit logs or Async events. No request body, password or token is collected by this tool.",
          )}
        </p>
        {error && (
          <p role="alert" className="mt-3 break-words text-sm text-danger">
            {tr(error)}
          </p>
        )}
      </Card>
      {data && (
        <>
          <Card className="p-5 space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge
                tone={data.evidenceStatus === "FOUND" ? "success" : "warning"}
              >
                {data.evidenceStatus === "FOUND"
                  ? tr("Persisted system evidence found")
                  : data.evidenceStatus === "DECLARED_ONLY"
                    ? tr("Only declared QA evidence")
                    : tr("No owned evidence found")}
              </Badge>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">{tr("Requested ID")}</dt>
                <dd className="break-all font-mono">{data.requestId}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">
                  {tr("Source request ID")}
                </dt>
                <dd className="break-all font-mono">{data.sourceRequestId}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted">
              {tr(
                "A missing trace is not proof that a request failed. HTTP errors and replays without persisted evidence must be verified in Network. QA records are learner-declared, not automatically verified results.",
              )}
            </p>
            {data.operationReferenceCount > 0 && !data.operations.length && (
              <p className="text-sm text-danger">
                {tr(
                  "Historical audit refers to an operation that is no longer present, for example after bank reset. No missing ledger is reconstructed.",
                )}
              </p>
            )}
            {data.truncated.length > 0 && (
              <p className="text-sm text-danger">
                {tr("Partial evidence:")} {data.truncated.join(", ")}
              </p>
            )}
          </Card>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {sections.map(([key, name]) => (
              <Card key={key} className="p-3">
                <p className="text-xs font-semibold text-muted">{tr(name)}</p>
                <p className="text-xl font-bold">{data[key].length}</p>
              </Card>
            ))}
          </div>
          {sections.map(([key, name]) => (
            <Card className="p-4" key={key}>
              <h2 className="font-semibold">
                {tr(name)} <Badge>{data[key].length}</Badge>
              </h2>
              {!data[key].length ? (
                <p className="mt-2 text-sm text-muted">
                  {tr("No matching records.")}
                </p>
              ) : (
                <div className="mt-3 max-h-[28rem] space-y-2 overflow-auto">
                  {data[key].map((row, i) => (
                    <details
                      key={
                        String(row.id ?? row.request_id ?? row.result_id ?? i) +
                        i
                      }
                      className="rounded-xl border border-line p-3"
                      open={data[key].length === 1}
                    >
                      <summary className="cursor-pointer text-sm font-semibold break-words">
                        {summaryText(key, row)}
                      </summary>
                      <pre className="mt-2 whitespace-pre-wrap break-all text-xs">
                        {JSON.stringify(row, null, 2)}
                      </pre>
                    </details>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </>
      )}
    </div>
  )
}
