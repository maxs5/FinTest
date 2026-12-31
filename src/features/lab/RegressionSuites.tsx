import { useEffect, useState } from "react"
import { Badge, Button, Card, inputClass } from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import {
  candidateRevisions,
  type CandidateRevision,
} from "../../../shared/candidate-revisions"
import { api } from "./client"
import {
  downloadAutomationJSON,
  executeAutomation,
  type History,
  type Run,
} from "./automation-client"

type Suite = {
  id: string
  name: string
  plans: {
    name: string
    steps: number
  }[]
}
type BatchHeader = {
  id: string
  name: string
  revision: CandidateRevision
  createdAt: string
  runIds: string[]
}
type Batch = BatchHeader & {
  runs: Run[]
  summary: {
    status: string
    total: number
    pending: number
    passed: number
    failed: number
    partial: number
  }
}
type Listing = {
  remainingSuites: number
  suites: Suite[]
  batches: BatchHeader[]
}
type Props = {
  history: History | null
  busy: boolean
  setBusy: (value: boolean) => void
  refreshHistory: () => Promise<void>
  openReport: (id: string) => Promise<void>
}
const endpoint = "/api/automation"
const post = <T,>(body: Record<string, unknown>) =>
  api<T>(endpoint, { method: "POST", body: JSON.stringify(body) })
const read = (id: string) =>
  api<Batch>(endpoint + "?batchId=" + encodeURIComponent(id))
export function RegressionSuites({
  history,
  busy,
  setBusy,
  refreshHistory,
  openReport,
}: Props) {
  const tr = useTranslation()
  const [listing, setListing] = useState<Listing | null>(null)
  const [name, setName] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const [revision, setRevision] = useState<CandidateRevision>("candidate-v1")
  const [batch, setBatch] = useState<Batch | null>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState<{
    suiteId: string
    revision: CandidateRevision
    executionKey: string
  } | null>(null)
  const [progress, setProgress] = useState("")
  const [expanded, setExpanded] = useState(false)
  async function refresh() {
    setListing(await api<Listing>(endpoint + "?view=suites"))
  }
  useEffect(() => {
    if (expanded)
      void api<Listing>(endpoint + "?view=suites")
        .then(setListing)
        .catch((e) => setError(String(e.message)))
  }, [expanded])
  async function operate(action: () => Promise<void>) {
    setBusy(true)
    setError("")
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      try {
        await Promise.all([refresh(), refreshHistory()])
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      }
      setProgress("")
      setBusy(false)
    }
  }
  async function execute(current: Batch) {
    setBatch(current)
    try {
      for (const [index, run] of current.runs.entries()) {
        if (run.summary.status !== "IN_PROGRESS") continue
        setProgress(
          index + 1 + "/" + current.runs.length + " · " + run.plan.name,
        )
        await executeAutomation(run, () => {})
      }
    } finally {
      setBatch(await read(current.id))
    }
  }
  async function start(suiteId: string) {
    const request =
      pending?.suiteId === suiteId && pending.revision === revision
        ? pending
        : { suiteId, revision, executionKey: crypto.randomUUID() }
    setPending(request)
    const started = await post<Batch>({ action: "suite.start", ...request })
    setPending(null)
    await execute(started)
  }
  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="font-semibold">{tr("Regression suites")}</h2>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => setExpanded((v) => !v)}
        >
          {tr(expanded ? "Hide suites" : "Open suites")}
        </Button>
      </div>
      {expanded && (
        <>
          <p className="text-sm text-muted">
            {tr(
              "Save up to five completed scenarios as a reusable suite. Every replay starts independent fixtures on the selected revision. Results are stored even if the browser closes.",
            )}
          </p>
          {error && (
            <p role="alert" className="text-danger text-sm break-all">
              {tr(error)}
            </p>
          )}
          <label className="block text-sm">
            {tr("Suite name")}
            <input
              className={inputClass + " mt-1"}
              aria-label={tr("Suite name")}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
            />
          </label>
          <div className="max-h-48 overflow-auto space-y-2">
            {history?.runs
              .filter((r) => r.summary.status !== "IN_PROGRESS")
              .map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.includes(r.id)}
                    disabled={
                      busy || (!selected.includes(r.id) && selected.length >= 5)
                    }
                    onChange={(e) =>
                      setSelected((v) =>
                        e.target.checked
                          ? [...v, r.id]
                          : v.filter((x) => x !== r.id),
                      )
                    }
                  />
                  <span>
                    {r.name} · {r.revision} · {r.summary.status}
                  </span>
                </label>
              ))}
          </div>
          <Button
            disabled={
              busy ||
              !name.trim() ||
              !selected.length ||
              !listing?.remainingSuites
            }
            onClick={() =>
              void operate(async () => {
                await post({
                  action: "suite.create",
                  name,
                  sourceRunIds: selected,
                })
                setName("")
                setSelected([])
              })
            }
          >
            {tr("Save suite")}
          </Button>
          <p className="text-xs text-muted">
            {tr("Suites remaining:")} {listing?.remainingSuites ?? "—"} ·{" "}
            {tr("Runs remaining:")} {history?.remaining ?? "—"}
          </p>
          <label className="block text-sm">
            {tr("Suite revision")}
            <select
              aria-label={tr("Suite revision")}
              className={inputClass + " mt-1"}
              disabled={busy}
              value={revision}
              onChange={(e) => {
                setRevision(e.target.value as CandidateRevision)
                setPending(null)
              }}
            >
              {candidateRevisions.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {pending && (
            <p className="text-xs text-muted">
              {tr(
                "If start was interrupted, retry the same suite to recover the original batch without consuming new runs.",
              )}
            </p>
          )}
          {listing?.suites.map((s) => (
            <div
              key={s.id}
              className="border border-line rounded-lg p-3 space-y-2"
            >
              <h3 className="font-medium">{s.name}</h3>
              <p className="text-xs">
                {s.plans.map((p) => p.name).join(" · ")}
              </p>
              <Button
                disabled={
                  busy ||
                  ((history?.remaining ?? 0) < s.plans.length &&
                    pending?.suiteId !== s.id)
                }
                onClick={() => void operate(() => start(s.id))}
              >
                {tr("Run suite")} · {s.plans.length}
              </Button>
            </div>
          ))}
          {progress && (
            <p role="status" className="text-sm">
              {tr("Automation is running…")} {progress}
            </p>
          )}
          {batch && (
            <div className="border border-line rounded-lg p-3 space-y-2">
              <h3 className="font-semibold">
                {tr("Suite report")} · {batch.name}
              </h3>
              <div className="flex gap-2 flex-wrap">
                <Badge>{batch.revision}</Badge>
                <Badge>{batch.summary.status}</Badge>
                <Badge>
                  Passed {batch.summary.passed}/{batch.summary.total}
                </Badge>
                <Badge>Failed {batch.summary.failed}</Badge>
                <Badge>Partial {batch.summary.partial}</Badge>
                <Badge>Pending {batch.summary.pending}</Badge>
              </div>
              {batch.runs.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap gap-2 items-center text-sm"
                >
                  <span>
                    {r.plan.name} · {r.summary.status}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void openReport(r.id)}
                  >
                    {tr("Open report")}
                  </Button>
                </div>
              ))}
              <p className="text-xs break-all">
                {tr("Batch ID:")} {batch.id}
              </p>
              <Button
                variant="secondary"
                onClick={() =>
                  downloadAutomationJSON(
                    batch,
                    "fintest-regression-suite-report.json",
                  )
                }
              >
                {tr("Download suite report")}
              </Button>
              {batch.summary.pending > 0 && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    void operate(async () => execute(await read(batch.id)))
                  }
                >
                  {tr("Resume suite")}
                </Button>
              )}
            </div>
          )}
          <h3 className="font-medium">{tr("Suite history")}</h3>
          {listing?.batches.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap justify-between items-center gap-2 border-b border-line py-2 text-sm"
            >
              <span>
                {b.name} · {b.revision} ·{" "}
                {new Date(b.createdAt).toLocaleString()}
              </span>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  void operate(async () => setBatch(await read(b.id)))
                }
              >
                {tr("Open suite report")}
              </Button>
            </div>
          ))}
        </>
      )}
    </Card>
  )
}
