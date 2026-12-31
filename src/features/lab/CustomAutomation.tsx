import { useEffect, useState } from "react"
import {
  Badge,
  Button,
  Card,
  inputClass,
  PageHeader,
} from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import { candidateOperations } from "../../../shared/blind-candidate-contract"
import {
  candidateRevisions,
  type CandidateRevision,
} from "../../../shared/candidate-revisions"
import {
  operators,
  parseAutomationPlan,
  type AssertionResult,
  type AutomationPlan,
  type Operator,
  type summarizeAutomation,
} from "../../../shared/custom-automation"
import { api } from "./client"
import { TraceLink } from "./TraceLink"
import { AutomationAttach } from "./AutomationAttach"

type AssertionDraft = {
  path: string
  operator: Operator
  expected: string
}
type StepDraft = {
  input: string
  assertions: AssertionDraft[]
}
type Draft = {
  name: string
  revision: CandidateRevision
  steps: StepDraft[]
}
type Summary = ReturnType<typeof summarizeAutomation>
type StepResult = {
  requestId: string
  index: number
  status: number
  transport?: "HTTP" | "MCP"
  data: unknown
  assertions: AssertionResult[]
}
type Run = {
  id: string
  originTransport?: "HTTP" | "MCP"
  plan: AutomationPlan
  build: {
    environment: string
    commit: string | null
  }
  steps: StepResult[]
  summary: Summary
}
type History = {
  remaining: number
  runs: {
    id: string
    name: string
    revision: CandidateRevision
    createdAt: string
    summary: Summary
  }[]
}
const pretty = (v: unknown) => JSON.stringify(v, null, 2)
const initialStep = (): StepDraft => ({
  input: pretty(candidateOperations[0].input),
  assertions: [{ path: "status", operator: "eq", expected: "201" }],
})
function toDraft(plan: AutomationPlan): Draft {
  return {
    name: plan.name,
    revision: plan.revision,
    steps: plan.steps.map((s) => ({
      input: pretty(s.input),
      assertions: s.assertions.map((a) => ({
        ...a,
        expected: JSON.stringify(a.expected),
      })),
    })),
  }
}
function toPlan(draft: Draft) {
  return parseAutomationPlan({
    schemaVersion: 1,
    name: draft.name,
    revision: draft.revision,
    steps: draft.steps.map((s) => ({
      input: JSON.parse(s.input),
      assertions: s.assertions.map((a) => ({
        path: a.path,
        operator: a.operator,
        expected: ["exists", "missing"].includes(a.operator)
          ? null
          : JSON.parse(a.expected),
      })),
    })),
  })
}
function download(value: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([pretty(value)], { type: "application/json" }),
  )
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function tone(value: string) {
  return value === "PASSED"
    ? "success"
    : value === "FAILED"
      ? "danger"
      : value === "PARTIAL"
        ? "warning"
        : "neutral"
}
export function CustomAutomation() {
  const tr = useTranslation()
  const [draft, setDraft] = useState<Draft>({
    name: "",
    revision: "candidate-v1",
    steps: [initialStep()],
  })
  const [history, setHistory] = useState<History | null>(null)
  const [run, setRun] = useState<Run | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [importText, setImportText] = useState("")
  const [importOpen, setImportOpen] = useState(false)
  const [completed, setCompleted] = useState<Run[]>([])
  async function refresh() {
    setHistory(await api<History>("/api/automation"))
  }
  async function detail(id: string) {
    return api<Run>("/api/automation?runId=" + encodeURIComponent(id))
  }
  useEffect(() => {
    void api<History>("/api/automation")
      .then(setHistory)
      .catch((e) => setError(String(e.message)))
  }, [])
  function updateStep(i: number, update: (s: StepDraft) => StepDraft) {
    setDraft((d) => ({
      ...d,
      steps: d.steps.map((s, j) => (j === i ? update(s) : s)),
    }))
  }
  function assertionChange(
    i: number,
    j: number,
    values: Partial<AssertionDraft>,
  ) {
    updateStep(i, (s) => ({
      ...s,
      assertions: s.assertions.map((a, k) =>
        j === k ? { ...a, ...values } : a,
      ),
    }))
  }
  async function execute(current: Run): Promise<Run> {
    setRun(current)
    for (
      let index = current.summary.completedSteps;
      index < current.plan.steps.length;
      index++
    ) {
      const res = await fetch("/api/automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "step", runId: current.id, index }),
      })
      const body = await res.json()
      const step = body.data?.step
      if (
        !step ||
        body.data.runId !== current.id ||
        step.index !== index ||
        step.status !== res.status ||
        step.requestId !== res.headers.get("x-request-id")
      )
        throw Error(body.error ?? "AUTOMATION_TRANSPORT_MISMATCH")
      current = {
        ...current,
        steps: [...current.steps, step],
        summary: body.data.summary,
      }
      setRun(current)
    }
    const saved = await detail(current.id)
    setRun(saved)
    return saved
  }
  async function start(both = false) {
    setError("")
    setBusy(true)
    setCompleted([])
    try {
      const plan = toPlan(draft)
      const revisions = both ? candidateRevisions : [plan.revision]
      const results: Run[] = []
      for (const revision of revisions) {
        const started = await api<Run>("/api/automation", {
          method: "POST",
          body: JSON.stringify({
            action: "start",
            plan: { ...plan, revision },
          }),
        })
        const saved = await execute(started)
        results.push(saved)
        setCompleted([...results])
      }
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? "Invalid JSON"
          : String(e instanceof Error ? e.message : e),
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
  async function openRun(id: string) {
    setBusy(true)
    setError("")
    setCompleted([])
    try {
      setRun(await detail(id))
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  async function resume() {
    if (!run) return
    setBusy(true)
    setError("")
    try {
      await execute(await detail(run.id))
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e))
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
    <div className="space-y-4">
      <PageHeader
        eyebrow={tr("Automation & agents")}
        title={tr("Custom automation")}
        description={tr(
          "Create your own checks, run real HTTP steps in an isolated fixture, and compare versions. The runner never changes your practice bank or reveals the answer key.",
        )}
      />
      {error && (
        <p
          role="alert"
          className="text-sm text-danger bg-danger-soft rounded-xl p-3 break-all"
        >
          {tr(error)}
        </p>
      )}
      <Card className="p-4 space-y-3">
        <h2 className="font-semibold">{tr("Test scenario")}</h2>
        <label className="block text-sm">
          {tr("Scenario name")}
          <input
            aria-label={tr("Scenario name")}
            className={inputClass + " mt-1"}
            value={draft.name}
            maxLength={80}
            disabled={busy}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label className="block text-sm">
          {tr("Candidate revision")}
          <select
            aria-label={tr("Candidate revision")}
            className={inputClass + " mt-1"}
            value={draft.revision}
            disabled={busy}
            onChange={(e) =>
              setDraft({
                ...draft,
                revision: e.target.value as CandidateRevision,
              })
            }
          >
            {candidateRevisions.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted">
          {tr(
            "Each run starts from a fresh synthetic fixture. Assertions use exact JSON types: write strings in quotes, numbers without quotes, true/false or null. UI assertions are skipped online and executed by the local Playwright runner.",
          )}
        </p>
        <datalist id="custom-paths">
          {[
            "status",
            "data.state.balances.EUR",
            "data.state.balances.recipientEUR",
            "data.state.balances.USD",
            "data.state.card.frozen",
            "data.state.ledger.length",
            "data.error",
            "data.replayed",
            "data.items.length",
            "ui.eur",
            "ui.recipient",
            "ui.usd",
            "ui.card",
          ].map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        {draft.steps.map((s, i) => (
          <div key={i} className="rounded-xl border border-line p-3 space-y-3">
            <div className="flex justify-between gap-2">
              <h3 className="font-medium">
                {tr("Step")} {i + 1}
              </h3>
              <Button
                variant="secondary"
                disabled={busy || draft.steps.length === 1}
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    steps: d.steps.filter((_, j) => j !== i),
                  }))
                }
              >
                {tr("Remove step")}
              </Button>
            </div>
            <label className="block text-sm">
              {tr("Operation template")}
              <select
                aria-label={tr("Operation template") + " " + (i + 1)}
                className={inputClass + " mt-1"}
                value=""
                disabled={busy}
                onChange={(e) => {
                  const t = candidateOperations[Number(e.target.value)]
                  if (t)
                    updateStep(i, (s) => ({ ...s, input: pretty(t.input) }))
                }}
              >
                <option value="">{tr("Choose operation")}</option>
                {candidateOperations.map((op, j) => (
                  <option key={op.label} value={j}>
                    {tr(op.label)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              {tr("Request JSON")}
              <textarea
                aria-label={tr("Request JSON") + " " + (i + 1)}
                className={inputClass + " mt-1 font-mono min-h-28"}
                value={s.input}
                disabled={busy}
                onChange={(e) =>
                  updateStep(i, (s) => ({ ...s, input: e.target.value }))
                }
              />
            </label>
            <h4 className="font-medium text-sm">{tr("Assertions")}</h4>
            {s.assertions.map((a, j) => (
              <div
                key={j}
                className="grid gap-2 rounded-lg bg-canvas p-2 sm:grid-cols-3"
              >
                <label className="text-xs">
                  {tr("Property path")}
                  <input
                    aria-label={
                      tr("Property path") + " " + (i + 1) + "." + (j + 1)
                    }
                    list="custom-paths"
                    value={a.path}
                    className={inputClass + " mt-1"}
                    disabled={busy}
                    onChange={(e) =>
                      assertionChange(i, j, { path: e.target.value })
                    }
                  />
                </label>
                <label className="text-xs">
                  {tr("Operator")}
                  <select
                    aria-label={tr("Operator") + " " + (i + 1) + "." + (j + 1)}
                    value={a.operator}
                    className={inputClass + " mt-1"}
                    disabled={busy}
                    onChange={(e) =>
                      assertionChange(i, j, {
                        operator: e.target.value as Operator,
                      })
                    }
                  >
                    {operators.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs">
                  {tr("Expected JSON value")}
                  <input
                    aria-label={
                      tr("Expected JSON value") + " " + (i + 1) + "." + (j + 1)
                    }
                    value={a.expected}
                    className={inputClass + " mt-1"}
                    disabled={
                      busy || ["exists", "missing"].includes(a.operator)
                    }
                    onChange={(e) =>
                      assertionChange(i, j, { expected: e.target.value })
                    }
                  />
                </label>
                <Button
                  variant="secondary"
                  disabled={busy || s.assertions.length === 1}
                  onClick={() =>
                    updateStep(i, (s) => ({
                      ...s,
                      assertions: s.assertions.filter((_, k) => k !== j),
                    }))
                  }
                >
                  {tr("Remove assertion")}
                </Button>
              </div>
            ))}
            <Button
              variant="secondary"
              disabled={busy || s.assertions.length >= 5}
              onClick={() =>
                updateStep(i, (s) => ({
                  ...s,
                  assertions: [
                    ...s.assertions,
                    {
                      path: "data.state.balances.EUR",
                      operator: "eq",
                      expected: '""',
                    },
                  ],
                }))
              }
            >
              {tr("Add assertion")}
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={busy || draft.steps.length >= 8}
            onClick={() =>
              setDraft((d) => ({ ...d, steps: [...d.steps, initialStep()] }))
            }
          >
            {tr("Add step")}
          </Button>
          <Button
            disabled={busy || !history || history.remaining < 1}
            onClick={() => void start()}
          >
            {tr("Run scenario")}
          </Button>
          <Button
            variant="secondary"
            disabled={busy || !history || history.remaining < 2}
            onClick={() => void start(true)}
          >
            {tr("Run on both versions")}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              try {
                download(toPlan(draft), "fintest-automation-plan.json")
              } catch (e) {
                setError(
                  e instanceof SyntaxError
                    ? "Invalid JSON"
                    : String(e instanceof Error ? e.message : e),
                )
              }
            }}
          >
            {tr("Download plan")}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => setImportOpen(!importOpen)}
          >
            {tr("Import plan")}
          </Button>
        </div>
        {importOpen && (
          <div className="space-y-2">
            <textarea
              aria-label={tr("Plan JSON")}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className={inputClass + " min-h-32 font-mono"}
              disabled={busy}
            />
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                try {
                  setDraft(toDraft(parseAutomationPlan(JSON.parse(importText))))
                  setImportOpen(false)
                  setError("")
                } catch (e) {
                  setError(
                    e instanceof SyntaxError
                      ? "Invalid JSON"
                      : "INVALID_AUTOMATION_PLAN",
                  )
                }
              }}
            >
              {tr("Load plan")}
            </Button>
          </div>
        )}
        {busy && (
          <p role="status" className="text-sm text-muted">
            {tr("Automation is running…")}
          </p>
        )}
      </Card>
      {completed.length > 1 && (
        <Card className="p-4">
          <h2 className="font-semibold">{tr("Version comparison")}</h2>
          {completed.map((r) => (
            <p key={r.id} className="mt-2 flex flex-wrap gap-2 items-center">
              {r.plan.revision}{" "}
              <Badge tone={tone(r.summary.status)}>{r.summary.status}</Badge>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void openRun(r.id)}
              >
                {tr("Open report")}
              </Button>
            </p>
          ))}
        </Card>
      )}
      {run && (
        <Card className="p-4 space-y-3 min-w-0">
          <h2 className="font-semibold">
            {tr("Automation report")} · {run.plan.name}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Badge>{run.plan.revision}</Badge>
            <Badge tone={tone(run.summary.status)}>{run.summary.status}</Badge>
            <Badge>Passed {run.summary.passed}</Badge>
            <Badge>Failed {run.summary.failed}</Badge>
            <Badge>Skipped {run.summary.skipped}</Badge>
          </div>
          <p className="text-xs break-all">
            {tr("Request ID:")} {run.id} <TraceLink requestId={run.id} />
          </p>
          <p className="text-xs break-all">
            {tr("Actual environment:")} {run.build.environment} ·{" "}
            {tr("Actual build:")} {run.build.commit ?? tr("Not reported")}
          </p>
          {run.steps.map((s) => (
            <details
              key={s.requestId}
              className="border border-line rounded-lg p-3"
            >
              <summary className="cursor-pointer">
                {tr("Step")} {s.index + 1} ·{" "}
                {s.transport === "MCP" ? "MCP / candidate status" : "HTTP"}{" "}
                {s.status} · {run.plan.revision}
              </summary>
              <p className="mt-2 text-xs break-all">
                {s.requestId} <TraceLink requestId={s.requestId} />
              </p>
              {s.assertions.map((a, i) => (
                <div
                  className="mt-2 border-t border-line pt-2 text-xs break-all"
                  key={i}
                >
                  <Badge tone={tone(a.outcome)}>{a.outcome}</Badge>{" "}
                  <code>
                    {a.path} {a.operator} {pretty(a.expected)}
                  </code>
                  <p>
                    {tr("Actual")}:{" "}
                    {a.present ? pretty(a.actual) : tr("Not reported")}
                  </p>
                </div>
              ))}
              <pre className="text-xs mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all">
                {pretty(s.data)}
              </pre>
            </details>
          ))}
          <div className="flex flex-wrap gap-2">
            {run.summary.status === "IN_PROGRESS" && (
              <Button disabled={busy} onClick={() => void resume()}>
                {tr("Resume run")}
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setDraft(toDraft(run.plan))}
            >
              {tr("Reuse plan")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => download(run, "fintest-automation-report.json")}
            >
              {tr("Download report")}
            </Button>
            <a
              href="#/test-runs"
              className="text-sm text-accent-strong underline m-2"
            >
              {tr("Test runs")}
            </a>
          </div>
        </Card>
      )}
      {run && run.summary.status !== "IN_PROGRESS" && (
        <AutomationAttach key={run.id} runId={run.id} />
      )}
      <Card className="p-4">
        <h2 className="font-semibold">{tr("Run history")}</h2>
        <p className="text-xs text-muted">
          {tr("Runs remaining:")} {history?.remaining ?? "—"}
        </p>
        {history?.runs.map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap justify-between items-center gap-2 border-b border-line py-2 text-sm"
          >
            <div>
              {r.name} · {r.revision}{" "}
              <Badge tone={tone(r.summary.status)}>{r.summary.status}</Badge>
            </div>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void openRun(r.id)}
            >
              {tr("Open report")}
            </Button>
          </div>
        ))}
        <p className="mt-3 text-xs text-muted">
          {tr(
            "For full real-browser checks, download the plan and run the local Playwright command in the project.",
          )}
        </p>
        <code className="block mt-2 break-all text-xs">
          pnpm qa:custom:ui fintest-automation-plan.json
        </code>
      </Card>
    </div>
  )
}
