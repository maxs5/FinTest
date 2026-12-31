import { useEffect, useState } from "react"
import {
  Badge,
  Button,
  Card,
  inputClass,
  PageHeader,
} from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import {
  candidateOperations,
  candidateRequirements,
} from "../../../shared/blind-candidate-contract"
import { api } from "./client"
import { TraceLink } from "./TraceLink"
import {
  candidateRevisions,
  initialRevision,
  type CandidateRevision,
} from "../../../shared/candidate-revisions"

type Build = {
  environment: string
  deploymentEnvironment: string | null
  commit: string | null
}
type Call = {
  requestId: string
  input: Record<string, unknown>
  status: number
  data: Record<string, unknown>
  sequence: number
  revision?: CandidateRevision
  build?: Build
}
type Workspace = {
  revision: CandidateRevision
  build: Build
  state: {
    balances: {
      EUR: string
      recipientEUR: string
      USD: string
    }
    card: {
      frozen: boolean
      dailySpent: string
      limit: string
    }
    ledger: Record<string, unknown>[]
    event: Record<string, unknown>
    demoNote: string
  }
  calls: Call[]
  remaining: number
}
type Catalog = {
  revision: string
  defects: {
    id: string
    title: string
    severity: string
    steps: Record<string, unknown>[]
    observations: {
      path: string
      expected: unknown
      actual: unknown
    }[]
  }[]
}
const pretty = (value: unknown) => JSON.stringify(value, null, 2)

function revisionFromLocation(): CandidateRevision {
  const requested = new URLSearchParams(
    window.location.hash.split("?")[1] ?? "",
  ).get("revision")
  return candidateRevisions.find((r) => r === requested) ?? initialRevision
}
export function BlindCandidateLab({ role }: { role?: string }) {
  const [revision, setRevision] =
    useState<CandidateRevision>(revisionFromLocation)
  useEffect(() => {
    const sync = () => setRevision(revisionFromLocation())
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [])
  function chooseRevision(value: CandidateRevision) {
    setRevision(value)
    window.location.hash = "/candidate?revision=" + value
  }
  const [operation, setOperation] = useState(0)
  const [input, setInput] = useState(pretty(candidateOperations[0].input))
  return (
    <CandidateWorkspace
      key={revision}
      role={role}
      revision={revision}
      onRevision={chooseRevision}
      operation={operation}
      setOperation={setOperation}
      input={input}
      setInput={setInput}
    />
  )
}

type CandidateWorkspaceProps = {
  role?: string
  revision: CandidateRevision
  onRevision: (value: CandidateRevision) => void
  operation: number
  setOperation: (value: number) => void
  input: string
  setInput: (value: string) => void
}
function CandidateWorkspace({
  role,
  revision,
  onRevision,
  operation,
  setOperation,
  input,
  setInput,
}: CandidateWorkspaceProps) {
  const tr = useTranslation()
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [response, setResponse] = useState<{
    status: number
    body: unknown
  } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const canSeeCatalog = role === "MENTOR"
  const endpoint = "/api/candidate?revision=" + revision
  async function load() {
    setWorkspace(await api<Workspace>(endpoint))
  }
  useEffect(() => {
    void api<Workspace>(endpoint)
      .then(setWorkspace)
      .catch((e) => setError(String(e.message)))
  }, [endpoint])
  async function send(reset = false) {
    setError("")
    setBusy(true)
    try {
      let parsed: unknown
      try {
        parsed = reset ? { operation: "reset" } : JSON.parse(input)
      } catch {
        setError("Invalid JSON")
        return
      }
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      })
      const body: unknown = await res.json()
      setResponse({ status: res.status, body })
      setConfirmReset(false)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  async function showCatalog() {
    setError("")
    setBusy(true)
    try {
      setCatalog(await api<Catalog>(endpoint + "&view=catalog"))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tr("Hands-on QA")}
        title={tr("Release candidate lab")}
        description={tr(
          "Explore a separate fictional bank release. Compare actual behavior with the requirements, collect evidence and report defects in QA Workspace. No solutions are provided in the learner view.",
        )}
      />
      <Card className="p-4">
        <label className="block text-sm font-semibold">
          {tr("Candidate revision")}
          <select
            aria-label={tr("Candidate revision")}
            className={inputClass + " mt-1"}
            value={revision}
            disabled={busy}
            onChange={(e) => onRevision(e.target.value as CandidateRevision)}
          >
            {candidateRevisions.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "Both revisions run on this stand but have separate data and evidence. Your request stays in the editor when switching versions. No fix list is disclosed.",
          )}
        </p>
        {workspace && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge>
              {tr("Actual environment:")} {workspace.build.environment}
            </Badge>
            <Badge>
              {tr("Deployment:")}{" "}
              {workspace.build.deploymentEnvironment ?? tr("Not reported")}
            </Badge>
            <p className="w-full rounded-lg bg-canvas p-2 text-xs break-all">
              <strong>{tr("Actual build:")} </strong>
              {workspace.build.commit ?? tr("Not reported")}
            </p>
          </div>
        )}
        <p className="mt-3 text-sm">
          {tr(
            "For a candidate bug marked Fixed, retest the same steps on the newer revision. Record a manual result with its new Request ID. Verify only if the actual result matches the requirement; otherwise reopen the bug.",
          )}
        </p>
      </Card>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft p-3 break-all text-danger"
        >
          {tr(error)}
        </p>
      )}
      {workspace && (
        <Card className="p-4 flex flex-wrap items-center gap-3">
          <Badge>{workspace.revision}</Badge>
          <Badge>{tr("Isolated release candidate")}</Badge>
          <span className="text-sm text-muted">
            {tr("Requests remaining:")} {workspace.remaining}
          </span>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void load().catch((e) => setError(String(e.message)))
            }
          >
            {tr("Refresh")}
          </Button>
          <Button
            variant="secondary"
            disabled={busy || workspace.remaining === 0}
            onClick={() => setConfirmReset(!confirmReset)}
          >
            {tr("Reset candidate")}
          </Button>
          {confirmReset && (
            <div className="w-full text-sm">
              <p>
                {tr(
                  "Reset only the fictional candidate state? Historical evidence and your banking and QA records remain.",
                )}
              </p>
              <Button
                className="mt-2"
                disabled={busy}
                onClick={() => void send(true)}
              >
                {tr("Confirm candidate reset")}
              </Button>
            </div>
          )}
        </Card>
      )}
      <Card className="p-4">
        <h2 className="font-semibold">{tr("Requirements")}</h2>
        {candidateRequirements.map((r) => (
          <details
            key={r.title}
            className="mt-2 border border-line rounded-lg p-3"
          >
            <summary className="font-medium cursor-pointer">
              {tr(r.title)}
            </summary>
            <p className="mt-2 text-sm text-muted">{tr(r.rules)}</p>
          </details>
        ))}
      </Card>
      {workspace && (
        <Card className="p-4">
          <h2 className="font-semibold">{tr("Candidate bank summary")}</h2>
          <div className="grid gap-3 mt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-canvas rounded-lg p-3">
              <p className="text-sm text-muted">{tr("EUR balance")}</p>
              <strong aria-label={tr("EUR balance")}>
                EUR {workspace.state.balances.EUR}
              </strong>
            </div>
            <div className="bg-canvas rounded-lg p-3">
              <p className="text-sm text-muted">{tr("Recipient balance")}</p>
              <strong aria-label={tr("Recipient balance")}>
                EUR{" "}
                {revision === "candidate-v2"
                  ? workspace.state.balances.recipientEUR
                  : Math.trunc(
                      Number(workspace.state.balances.recipientEUR),
                    ).toFixed(2)}
              </strong>
            </div>
            <div className="bg-canvas rounded-lg p-3">
              <p className="text-sm text-muted">{tr("USD balance")}</p>
              <strong aria-label={tr("USD balance")}>
                USD {workspace.state.balances.USD}
              </strong>
            </div>
            <div className="bg-canvas rounded-lg p-3">
              <p className="text-sm text-muted">{tr("Card status")}</p>
              <strong aria-label={tr("Card status")}>{tr("Active")}</strong>
              <p className="text-xs">
                {tr("Daily spending")}: EUR {workspace.state.card.dailySpent} /{" "}
                {workspace.state.card.limit}
              </p>
            </div>
          </div>
        </Card>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-4 min-w-0">
          <h2 className="font-semibold">{tr("Candidate request")}</h2>
          <p className="text-sm text-muted mt-1">
            <code>POST {endpoint}</code> ·{" "}
            {tr("Edit the JSON payload and send a real HTTP request.")}
          </p>
          <label className="block mt-3 text-sm font-medium">
            {tr("Operation")}
            <select
              className={inputClass + " mt-1"}
              value={operation}
              onChange={(e) => {
                const i = Number(e.target.value)
                setOperation(i)
                setInput(pretty(candidateOperations[i].input))
              }}
            >
              {candidateOperations.map((op, i) => (
                <option value={i} key={op.label}>
                  {tr(op.label)}
                </option>
              ))}
            </select>
          </label>
          <label className="block mt-3 text-sm font-medium">
            {tr("Request JSON")}
            <textarea
              aria-label={tr("Request JSON")}
              className={inputClass + " mt-1 font-mono min-h-40"}
              value={input}
              maxLength={8192}
              onChange={(e) => setInput(e.target.value)}
            />
          </label>
          <Button
            className="mt-3"
            disabled={busy || !workspace || workspace.remaining === 0}
            onClick={() => void send()}
          >
            {tr("Send candidate request")}
          </Button>
          {response && (
            <div className="mt-3 space-y-2">
              <Badge>HTTP {response.status}</Badge>
              <pre className="bg-canvas p-3 rounded-lg text-xs max-h-80 overflow-auto whitespace-pre-wrap break-all">
                {pretty(response.body)}
              </pre>
            </div>
          )}
        </Card>
        <Card className="p-4 min-w-0">
          <h2 className="font-semibold">{tr("Current candidate state")}</h2>
          {workspace ? (
            <pre className="mt-3 bg-canvas p-3 rounded-lg text-xs max-h-[35rem] overflow-auto whitespace-pre-wrap break-all">
              {pretty(workspace.state)}
            </pre>
          ) : (
            <p role="status">{tr("Loading practice…")}</p>
          )}
        </Card>
      </div>
      <Card className="p-4">
        <h2 className="font-semibold">
          {tr("Request evidence · newest first")}
        </h2>
        <p className="text-xs text-muted">
          {tr(
            "Last 40 requests are shown here; use the request ID in QA results and audit trace.",
          )}
        </p>
        {!workspace?.calls.length && (
          <p className="mt-2 text-sm text-muted">{tr("No requests yet.")}</p>
        )}
        {workspace?.calls.map((c) => (
          <details
            className="mt-2 border border-line p-3 rounded-lg"
            key={c.requestId}
          >
            <summary className="cursor-pointer text-sm font-medium">
              #{c.sequence} · {c.revision ?? revision} · HTTP {c.status} ·{" "}
              {String(c.input.operation)}
            </summary>
            <p className="text-xs break-all mt-2">
              {tr("Request ID:")} <code>{c.requestId}</code>
            </p>
            <TraceLink requestId={c.requestId} />
            <p className="text-xs text-muted break-all">
              {tr("Build at request:")} {c.build?.commit ?? tr("Not reported")}
            </p>
            <pre className="text-xs mt-2 whitespace-pre-wrap break-all">
              {pretty({ request: c.input, response: c.data })}
            </pre>
          </details>
        ))}
        <div className="flex flex-wrap gap-3 mt-4">
          <a
            className="text-sm text-accent-strong underline"
            href="#/test-cases"
          >
            {tr("Test cases")}
          </a>
          <a
            className="text-sm text-accent-strong underline"
            href="#/test-runs"
          >
            {tr("Test runs")}
          </a>
          <a className="text-sm text-accent-strong underline" href="#/bugs">
            {tr("Bugs")}
          </a>
        </div>
      </Card>
      {canSeeCatalog && (
        <Card className="p-4">
          <h2 className="font-semibold">{tr("Mentor answer key")}</h2>
          <p className="text-sm text-muted">
            {tr(
              "Spoiler warning: this restricted catalog contains the exact known defects and reproduction steps.",
            )}
          </p>
          <Button
            className="mt-3"
            variant="secondary"
            disabled={busy}
            onClick={() => (catalog ? setCatalog(null) : void showCatalog())}
          >
            {tr(catalog ? "Hide answer key" : "Reveal answer key")}
          </Button>
          {catalog && (
            <div className="mt-4 space-y-2">
              <p>
                {catalog.defects.length} {tr("known defects")}
              </p>
              {catalog.defects.map((d) => (
                <details
                  key={d.id}
                  className="border border-line rounded-lg p-3"
                >
                  <summary className="cursor-pointer">
                    {d.id} · {d.severity} · {d.title}
                  </summary>
                  <p className="text-sm mt-2">
                    {tr(
                      "Start from a reset candidate. Execute each request in order.",
                    )}
                  </p>
                  <pre className="text-xs whitespace-pre-wrap break-all mt-2">
                    {pretty(d.steps)}
                  </pre>
                  {d.observations.map((o) => (
                    <div key={o.path} className="text-sm mt-2">
                      <code>{o.path}</code>
                      <p>
                        {tr("Expected")}: {pretty(o.expected)}
                      </p>
                      <p>
                        {tr("Actual")}: {pretty(o.actual)}
                      </p>
                    </div>
                  ))}
                </details>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
