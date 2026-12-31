import { TraceLink } from "./TraceLink"
import { useTranslation } from "../../i18n/Language"
import { useEffect, useState } from "react"
import {
  Badge,
  Button,
  Card,
  inputClass,
  PageHeader,
} from "../../components/ui"
import type { PageId } from "../../components/AppShell"
import { api, ApiError } from "./client"

type Task = {
  key: string
  title: string
  area: string
  level: string
  mode: "BANK" | "SANDBOX"
  objective: string
  contract: string[]
  page: PageId
  deliverable: string
}
type Progress = {
  task_key: string
  status: "IN_PROGRESS" | "SUBMITTED"
  balance_cents: number
  received_cents: number
  generation: number
  result_id: string | null
  bug_id: string | null
}
type Call = {
  task_key: string
  generation: number
  request_id: string
  amount: string
  idempotency_key: string
  http_status: number
  response: Record<string, unknown>
}
type Result = {
  id: string
  title: string
  case_title: string
  status: string
  request_id: string | null
}
type Bug = {
  id: string
  result_id: string
  title: string
}
type Workspace = {
  tasks: Task[]
  progress: Progress[]
  calls: Call[]
  results: Result[]
  bugs: Bug[]
}
const label = (progress?: Progress) =>
  progress?.status === "SUBMITTED"
    ? "Submitted"
    : progress
      ? "In progress"
      : "Not started"
const format = (value: number) => (value / 100).toFixed(2)
export function PracticeLab({
  onNavigate,
}: {
  onNavigate: (page: PageId) => void
}) {
  const tr = useTranslation()

  const [data, setData] = useState<Workspace | null>(null)
  const [selected, setSelected] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [amount, setAmount] = useState("10.00")
  const [key, setKey] = useState("practice-1")
  const [resultId, setResultId] = useState("")
  const [bugId, setBugId] = useState("")
  async function refresh() {
    const workspace = await api<Workspace>("/api/practice")
    setData(workspace)
  }
  useEffect(() => {
    void api<Workspace>("/api/practice")
      .then(setData)
      .catch((e) => setError(String(e.message)))
  }, [])
  const task = data?.tasks.find((t) => t.key === selected) ?? data?.tasks[0]
  const progress = data?.progress.find((p) => p.task_key === task?.key)
  const calls = data?.calls.filter((c) => c.task_key === task?.key) ?? []
  const results = (data?.results ?? []).filter(
    (r) =>
      task?.mode !== "SANDBOX" ||
      (r.status === "FAILED" &&
        calls.some((c) => c.request_id === r.request_id)),
  )
  const bugs = data?.bugs.filter((b) => b.result_id === resultId) ?? []
  function choose(t: Task) {
    setSelected(t.key)
    setResultId("")
    setBugId("")
    setAmount("10.00")
    setKey("practice-1")
    setError("")
    setMessage("")
  }
  async function send(action: string, values: Record<string, unknown> = {}) {
    if (!task) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const response = await api<Record<string, unknown>>("/api/practice", {
        method: "POST",
        body: JSON.stringify({ action, taskKey: task.key, ...values }),
      })
      setMessage(
        action === "submit"
          ? "Submitted for review. This is not an automatic pass."
          : action === "sandbox.run"
            ? JSON.stringify(response)
            : action === "sandbox.reset"
              ? "Fresh sandbox generation. Earlier evidence remains."
              : "Practice started.",
      )
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.status +
              " " +
              e.message +
              (e.requestId ? " · " + e.requestId : "")
          : String(e),
      )
    } finally {
      try {
        await refresh()
      } catch (e) {
        setError(String(e))
      }
      setBusy(false)
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tr("Hands-on QA")}
        title={tr("Practice backlog")}
        description={tr(
          "Choose a ticket, investigate the contract, run actual checks, and submit linked QA evidence. Sandbox release candidates are deliberately isolated from your bank.",
        )}
        actions={
          <Button
            variant="secondary"
            onClick={() => void refresh().catch((e) => setError(String(e)))}
          >
            {tr("Refresh")}
          </Button>
        }
      />
      {error && (
        <p
          role="alert"
          className="break-all rounded-xl bg-danger-soft p-3 text-sm text-danger"
        >
          {tr(error)}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="break-all rounded-xl bg-success-soft p-3 text-sm text-success"
        >
          {tr(message)}
        </p>
      )}
      {!data && !error && <p role="status">{tr("Loading practice…")}</p>}
      {data && task && (
        <div className="grid gap-4 xl:grid-cols-[minmax(245px,0.75fr)_minmax(0,1.6fr)]">
          <Card className="p-4">
            <h2 className="font-semibold">
              {tr("Tickets ·")}{" "}
              {data.progress.filter((p) => p.status === "SUBMITTED").length}/
              {data.tasks.length} {tr("submitted")}
            </h2>
            <div className="mt-3 space-y-2">
              {data.tasks.map((t) => (
                <button
                  key={t.key}
                  onClick={() => choose(t)}
                  disabled={busy}
                  aria-pressed={task.key === t.key}
                  className={
                    "w-full rounded-xl border p-3 text-left " +
                    (task.key === t.key
                      ? "border-accent bg-accent/5"
                      : "border-line hover:bg-canvas")
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-xs font-bold text-muted">
                      {t.key} · {tr(t.level)}
                    </span>
                    <Badge>
                      {tr(
                        label(data.progress.find((p) => p.task_key === t.key)),
                      )}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm font-semibold">{tr(t.title)}</p>
                  <p className="mt-1 text-xs text-muted">{tr(t.area)}</p>
                </button>
              ))}
            </div>
          </Card>
          <div className="min-w-0 space-y-4">
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{task.key}</Badge>
                <Badge tone={task.mode === "SANDBOX" ? "warning" : "info"}>
                  {task.mode === "SANDBOX"
                    ? tr("Isolated release candidate")
                    : tr("Bank workspace")}
                </Badge>
                <Badge
                  tone={
                    progress?.status === "SUBMITTED" ? "success" : "neutral"
                  }
                >
                  {tr(label(progress))}
                </Badge>
              </div>
              <h2 className="mt-3 text-xl font-semibold">{tr(task.title)}</h2>
              <p className="mt-2 text-sm text-muted">{tr(task.objective)}</p>
              <h3 className="mt-5 text-sm font-bold">
                {tr("Acceptance criteria")}
              </h3>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
                {task.contract.map((c) => (
                  <li key={c}>{tr(c)}</li>
                ))}
              </ul>
              <p className="mt-4 rounded-xl bg-canvas p-3 text-sm">
                <strong>{tr("Deliverable:")} </strong>
                {tr(task.deliverable)}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {!progress && (
                  <Button disabled={busy} onClick={() => void send("start")}>
                    {tr("Start ticket")}
                  </Button>
                )}
                {task.mode === "BANK" && (
                  <Button
                    variant="secondary"
                    onClick={() => onNavigate(task.page)}
                  >
                    {tr("Open test area")}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => onNavigate("test-cases")}
                >
                  {tr("Test cases")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => onNavigate("test-runs")}
                >
                  {tr("Test runs")}
                </Button>
                <Button variant="secondary" onClick={() => onNavigate("bugs")}>
                  {tr("Bugs")}
                </Button>
              </div>
            </Card>
            {task.mode === "SANDBOX" && progress && (
              <Card className="p-5">
                <h3 className="text-lg font-semibold">
                  {tr("Release candidate sandbox")}
                </h3>
                <p className="mt-1 text-sm text-muted">
                  {tr(
                    "These are real server-side practice requests with separate persistent balances; no change to your banking account. Observe behavior and compare it with the acceptance criteria.",
                  )}
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <Badge tone="info">
                    EUR {format(progress.balance_cents)}
                  </Badge>
                  <Badge tone="info">
                    USD {format(progress.received_cents)}
                  </Badge>
                  <Badge>
                    {tr("Generation")} {progress.generation}/5
                  </Badge>
                </div>
                {progress.status === "IN_PROGRESS" && (
                  <>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <label className="text-sm font-semibold">
                        {tr("Amount")}
                        <input
                          aria-label={tr("Sandbox amount")}
                          className={inputClass + " mt-1"}
                          value={amount}
                          maxLength={32}
                          onChange={(e) => setAmount(e.target.value)}
                        />
                      </label>
                      <label className="text-sm font-semibold">
                        {tr("Idempotency key")}
                        <input
                          aria-label={tr("Sandbox idempotency key")}
                          className={inputClass + " mt-1"}
                          value={key}
                          maxLength={100}
                          onChange={(e) => setKey(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        disabled={busy || !key}
                        onClick={() =>
                          void send("sandbox.run", {
                            amount,
                            idempotencyKey: key,
                          })
                        }
                      >
                        {tr("Send candidate request")}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busy || progress.generation >= 5}
                        onClick={() => void send("sandbox.reset")}
                      >
                        {tr("Reset sandbox")}
                      </Button>
                    </div>
                  </>
                )}
                <h4 className="mt-5 font-semibold">
                  {tr("Request evidence · newest first")}
                </h4>
                <p className="text-xs text-muted">
                  {tr(
                    "Use the request ID in a manual failed test result. Older generations remain visible.",
                  )}
                </p>
                {calls.length === 0 && (
                  <p className="mt-2 text-sm text-muted">
                    {tr("No requests yet.")}
                  </p>
                )}
                <div className="mt-3 max-h-[32rem] space-y-2 overflow-y-auto">
                  {calls.map((c) => (
                    <details
                      key={c.request_id}
                      className="rounded-xl border border-line p-3"
                    >
                      <summary className="cursor-pointer text-sm font-semibold">
                        HTTP {c.http_status} · {c.amount || "(empty)"} EUR ·{" "}
                        {c.idempotency_key} {tr("· Gen")} {c.generation}
                      </summary>
                      <p className="mt-2 break-all text-xs">
                        {tr("Request ID:")} <code>{c.request_id}</code>
                      </p>
                      <TraceLink requestId={c.request_id} />
                      <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all text-xs">
                        {JSON.stringify(c.response, null, 2)}
                      </pre>
                    </details>
                  ))}
                </div>
              </Card>
            )}
            {progress && (
              <Card className="p-5">
                <h3 className="text-lg font-semibold">
                  {tr("Submit evidence")}
                </h3>
                <p className="mt-1 text-sm text-muted">
                  {tr(
                    "Link an existing completed manual result. For incident tickets, link the failed result and its bug. Submission does not mean approved or passed.",
                  )}
                </p>
                {progress.status === "SUBMITTED" ? (
                  <p className="mt-3 text-sm text-success">
                    {tr("Submitted · result")} {progress.result_id}
                    {progress.bug_id ? tr(" · bug ") + progress.bug_id : ""}
                  </p>
                ) : (
                  <>
                    <label className="mt-3 block text-sm font-semibold">
                      {tr("Test result")}
                      <select
                        aria-label={tr("Practice result")}
                        value={resultId}
                        onChange={(e) => {
                          setResultId(e.target.value)
                          setBugId("")
                        }}
                        className={inputClass + " mt-1"}
                      >
                        <option value="">{tr("Select result")}</option>
                        {results.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.case_title} · {r.status} · {r.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="mt-3 block text-sm font-semibold">
                      {tr("Linked bug")}
                      <select
                        aria-label={tr("Practice bug")}
                        value={bugId}
                        onChange={(e) => setBugId(e.target.value)}
                        className={inputClass + " mt-1"}
                      >
                        <option value="">
                          {tr("Select bug")}{" "}
                          {task.mode === "BANK" ? tr("(optional)") : ""}
                        </option>
                        {bugs.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button
                      className="mt-4"
                      disabled={
                        busy || !resultId || (task.mode === "SANDBOX" && !bugId)
                      }
                      onClick={() =>
                        void send("submit", { resultId, bugId: bugId || null })
                      }
                    >
                      {tr("Submit ticket")}
                    </Button>
                  </>
                )}
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
