import { ReleaseReadiness } from "./ReleaseReadiness"
import { useWorkspaceTarget } from "./useWorkspaceTarget"
import { TraceLink } from "./TraceLink"
import { useTranslation } from "../../i18n/Language"
import { useState, type FormEvent, type ReactNode } from "react"
import {
  Button,
  Card,
  Field,
  inputClass,
  PageHeader,
  Badge,
} from "../../components/ui"
import { api, ApiError } from "./client"
import { useRead, ErrorText } from "./BankingPages"

type Base = { id: string }
type Requirement = Base & {
  title: string
  specification: string
  status: string
}
type TestCase = Base & {
  requirement_id: string
  title: string
  steps: string
  expected: string
  preconditions: string
  postconditions: string
  priority: string
  automation_ref: string | null
}
type Release = Base & {
  title: string
  notes: string
}
type Run = Base & {
  title: string
  release_id: string | null
  source: string
  environment: string
}
type Result = Base & {
  run_id: string
  case_id: string | null
  title: string
  status: string
  evidence: string
  request_id: string | null
  duration_ms: number | null
  created_at: string
}
type Bug = Base & {
  title: string
  result_id: string
  steps: string
  expected: string
  actual: string
  severity: string
  status: string
  retest_result_id: string | null
  fixed_at: string | null
}
export type Workspace = {
  requirements: Requirement[]
  cases: TestCase[]
  releases: Release[]
  runs: Run[]
  results: Result[]
  bugs: Bug[]
}
type Kind = "qa-dashboard" | "requirements" | "test-cases" | "test-runs" | "bugs" | "releases" | "reports" | "environments"

const EMPTY: Workspace = {
  requirements: [],
  cases: [],
  releases: [],
  runs: [],
  results: [],
  bugs: [],
}
const headings: Record<Kind, string> = {
  "qa-dashboard": "Quality overview",
  requirements: "Requirements",
  "test-cases": "Test cases",
  "test-runs": "Test runs",
  bugs: "Defects",
  releases: "Release test plans",
  reports: "QA reports",
  environments: "Test environments",
}
const severity = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
const statuses = ["PASSED", "FAILED", "BLOCKED", "SKIPPED"]
const transition: Record<string, string[]> = {
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["OPEN", "FIXED"],
  FIXED: ["OPEN", "VERIFIED"],
  VERIFIED: ["OPEN"],
}
function Text({
  name,
  label,
  optional = false,
  multiline = false,
  max = 160,
}: {
  name: string
  label: string
  optional?: boolean
  multiline?: boolean
  max?: number
}) {
  return (
    <Field label={label}>
      {multiline ? (
        <textarea
          name={name}
          className={inputClass + " min-h-20"}
          required={!optional}
          maxLength={max}
        />
      ) : (
        <input
          name={name}
          className={inputClass}
          required={!optional}
          maxLength={max}
        />
      )}
    </Field>
  )
}
function Select({
  name,
  label,
  options,
  optional = false,
  defaultValue,
}: {
  name: string
  label: string
  options: {
    value: string
    label: string
  }[]
  optional?: boolean
  defaultValue?: string
}) {
  const tr = useTranslation()

  return (
    <Field label={label}>
      <select
        aria-label={label}
        name={name}
        className={inputClass}
        required={!optional}
        defaultValue={
          options.some((o) => o.value === defaultValue) ? defaultValue : ""
        }
      >
        <option value="">{optional ? tr("None") : tr("Select…")}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}
const options = (values: string[]) =>
  values.map((value) => ({ value, label: value }))
const items = (
  rows: {
    id: string
    title: string
  }[],
) => rows.map((r) => ({ value: r.id, label: r.title }))
function Item({
  anchorId,
  title,
  detail,
  children,
}: {
  anchorId?: string
  title: string
  detail?: string
  children?: ReactNode
}) {
  return (
    <Card
      id={anchorId ? "item-" + anchorId : undefined}
      className="p-5 space-y-3 scroll-mt-20"
    >
      <div>
        <h2 className="font-semibold break-words">{title}</h2>
        {detail && <p className="text-sm text-muted">{detail}</p>}
      </div>
      {children}
    </Card>
  )
}
function Ref({ id }: { id: string }) {
  return <code className="block break-all text-xs text-muted">{id}</code>
}
function Note({ name, value }: Record<"name" | "value", string>) {
  return value ? (
    <div>
      <p className="text-xs font-semibold text-muted">{name}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{value}</p>
    </div>
  ) : null
}
function Status({ value }: { value: string }) {
  return (
    <Badge
      tone={
        ["PASSED", "READY", "VERIFIED"].includes(value)
          ? "success"
          : ["FAILED", "OPEN", "CRITICAL"].includes(value)
            ? "danger"
            : "warning"
      }
    >
      {value}
    </Badge>
  )
}
function nameOf(
  rows: {
    id: string
    title: string
  }[],
  id: string | null,
) {
  return rows.find((x) => x.id === id)?.title ?? "Not linked"
}
function QAForm({
  action,
  title,
  children,
  disabled = false,
  extra = {},
  pending,
  onSubmit,
}: {
  action: string
  title: string
  children: ReactNode
  disabled?: boolean
  extra?: Record<string, unknown>
  pending: boolean
  onSubmit: (
    action: string,
    e: FormEvent<HTMLFormElement>,
    extra?: Record<string, unknown>,
  ) => Promise<void>
}) {
  return (
    <Card className="p-5">
      <form
        className="space-y-3"
        onSubmit={(e) => void onSubmit(action, e, extra)}
      >
        <h2 className="font-semibold">{title}</h2>
        {children}
        <Button type="submit" disabled={pending || disabled}>
          {title}
        </Button>
      </form>
    </Card>
  )
}

export function LiveQAWorkspace({ kind }: { kind: Kind }) {
  const tr = useTranslation()

  const read = useRead<Workspace>("/api/qa")
  const target = useWorkspaceTarget(Boolean(read.data) && !read.loading)
  const [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("")
  const data = read.data ?? EMPTY
  async function save(action: string, args: Record<string, unknown>) {
    if (pending) return false
    setPending(true)
    setError("")
    setNotice("")
    try {
      await api("/api/qa", {
        method: "POST",
        body: JSON.stringify({ action, ...args }),
      })
      await read.reload()
      setNotice("Saved to your QA workspace.")
      return true
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.status +
              " " +
              tr(e.message) +
              (e.requestId ? " · " + e.requestId : "")
          : e instanceof Error
            ? e.message
            : "Request failed",
      )
      return false
    } finally {
      setPending(false)
    }
  }
  async function submit(
    action: string,
    event: FormEvent<HTMLFormElement>,
    extra: Record<string, unknown> = {},
  ) {
    event.preventDefault()
    const form = event.currentTarget
    const args = Object.fromEntries(
      [...new FormData(form)].filter(
        ([, v]) => typeof v === "string" && v !== "",
      ),
    )
    if (await save(action, { ...args, ...extra })) form.reset()
  }
  const covered = new Set(data.cases.map((c) => c.requirement_id)).size
  const count = (status: string) =>
    data.results.filter((r) => r.status === status).length
  const failed = data.results.filter(
    (r) =>
      r.status === "FAILED" && !data.bugs.some((b) => b.result_id === r.id),
  )
  const manualRuns = data.runs.filter((r) => r.source === "MANUAL")
  const summary = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Item title={tr("Requirement coverage")}>
        <p className="text-2xl font-semibold">
          {covered}/{data.requirements.length}
        </p>
        <p className="text-xs text-muted">
          {tr("Requirements with at least one linked case")}
        </p>
      </Item>
      <Item title={tr("Results")}>
        <p className="text-2xl font-semibold">{data.results.length}</p>
        <p className="text-xs text-muted">
          {count("PASSED")} {tr("passed ·")} {count("FAILED")} {tr("failed")}
        </p>
      </Item>
      <Item title={tr("Open defects")}>
        <p className="text-2xl font-semibold">
          {data.bugs.filter((b) => b.status !== "VERIFIED").length}
        </p>
        <p className="text-xs text-muted">{tr("Not verified")}</p>
      </Item>
      <Item title={tr("Runs")}>
        <p className="text-2xl font-semibold">{data.runs.length}</p>
        <p className="text-xs text-muted">
          {tr("Manual and imported evidence")}
        </p>
      </Item>
    </div>
  )
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tr("Private QA workspace")}
        title={tr(headings[kind])}
        description={tr(
          "Actual persisted records for this learner; no generated scores or fake execution results.",
        )}
        actions={
          <Button
            variant="secondary"
            disabled={pending || read.loading}
            onClick={() => void read.reload()}
          >
            {tr("Refresh")}
          </Button>
        }
      />
      <ErrorText message={error || read.error} />
      {read.loading && <p role="status">{tr("Loading workspace…")}</p>}
      {notice && (
        <p role="status" className="text-success">
          {tr(notice)}
        </p>
      )}
      {read.data && (
        <>
          {kind === "qa-dashboard" && (
            <>
              {summary}
              <Item title={tr("Traceability workflow")}>
                <p className="text-sm">
                  {tr(
                    "Create a requirement → linked case → release plan / manual run → actual result → defect → retest. Automated JSON evidence links by exact automation reference.",
                  )}
                </p>
                <div className="flex flex-wrap gap-3">
                  {[
                    "requirements",
                    "test-cases",
                    "test-runs",
                    "bugs",
                    "releases",
                    "agent-qa",
                  ].map((p) => (
                    <a
                      key={p}
                      href={"#/" + p}
                      className="text-accent-strong text-sm font-semibold"
                    >
                      {p}
                    </a>
                  ))}
                </div>
              </Item>
            </>
          )}
          {kind === "requirements" && (
            <>
              <QAForm
                pending={pending}
                onSubmit={submit}
                action="requirement.create"
                title={tr("Create requirement")}
              >
                <Text name="title" label={tr("Requirement title")} />
                <Text
                  name="specification"
                  label={tr("Specification")}
                  multiline
                  max={4000}
                />
              </QAForm>
              {data.requirements.map((r) => (
                <Item
                  key={r.id}
                  anchorId={r.id}
                  title={r.title}
                  detail={
                    data.cases.filter((c) => c.requirement_id === r.id).length +
                    " linked cases"
                  }
                >
                  <Status value={r.status} />
                  <Note name={tr("Specification")} value={r.specification} />
                  <Ref id={r.id} />
                  <Button
                    variant="secondary"
                    disabled={pending}
                    onClick={() =>
                      void save("requirement.status", {
                        id: r.id,
                        status: r.status === "READY" ? "DRAFT" : "READY",
                      })
                    }
                  >
                    {r.status === "READY" ? tr("Mark draft") : tr("Mark ready")}
                  </Button>
                </Item>
              ))}
            </>
          )}
          {kind === "test-cases" && (
            <>
              <QAForm
                pending={pending}
                onSubmit={submit}
                action="case.create"
                title={tr("Create test case")}
                disabled={!data.requirements.length}
              >
                <Select
                  name="requirementId"
                  label={tr("Requirement")}
                  options={items(data.requirements)}
                  defaultValue={target ?? undefined}
                  key={target ?? ""}
                />
                <Text name="title" label={tr("Case title")} />
                <Text
                  name="preconditions"
                  label={tr("Preconditions (optional)")}
                  multiline
                  optional
                  max={4000}
                />
                <Text name="steps" label={tr("Steps")} multiline max={4000} />
                <Text
                  name="expected"
                  label={tr("Expected result")}
                  multiline
                  max={4000}
                />
                <Text
                  name="postconditions"
                  label={tr(
                    "Postconditions (only if state changed; restore initial value)",
                  )}
                  multiline
                  optional
                  max={4000}
                />
                <Select
                  name="priority"
                  label={tr("Priority")}
                  options={options(severity)}
                />
                <Text
                  name="automationRef"
                  label={tr("Exact automated test name (optional)")}
                  max={500}
                  optional
                />
              </QAForm>
              {data.cases.map((c) => (
                <Item
                  key={c.id}
                  anchorId={c.id}
                  title={c.title}
                  detail={
                    tr("Requirement: ") +
                    nameOf(data.requirements, c.requirement_id)
                  }
                >
                  <Status value={c.priority} />
                  <Note name={tr("Preconditions")} value={c.preconditions} />
                  <Note name={tr("Steps")} value={c.steps} />
                  <Note name={tr("Expected result")} value={c.expected} />
                  <Note name={tr("Postconditions")} value={c.postconditions} />
                  <Note
                    name="Automation reference"
                    value={c.automation_ref ?? ""}
                  />
                  <Ref id={c.id} />
                </Item>
              ))}
            </>
          )}
          {kind === "releases" && (
            <>
              <QAForm
                pending={pending}
                onSubmit={submit}
                action="release.create"
                title={tr("Create release plan")}
              >
                <Text name="title" label={tr("Version or release name")} />
                <Text
                  name="notes"
                  label={tr("Scope / notes")}
                  multiline
                  optional
                  max={4000}
                />
              </QAForm>
              {data.releases.map((r) => (
                <Item
                  key={r.id}
                  anchorId={r.id}
                  title={r.title}
                  detail="Test plan only, does not deploy"
                >
                  <Note name={tr("Notes")} value={r.notes} />
                  <p className="text-sm">
                    {data.runs.filter((run) => run.release_id === r.id).length}{" "}
                    {tr("linked runs")}
                  </p>
                  <Ref id={r.id} />
                </Item>
              ))}
            </>
          )}
          {kind === "test-runs" && (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <QAForm
                  pending={pending}
                  onSubmit={submit}
                  action="run.create"
                  title={tr("Create manual run")}
                >
                  <Text name="title" label={tr("Run title")} />
                  <Select
                    name="environment"
                    label={tr("Environment (manual declaration)")}
                    options={options(["LOCAL", "QA", "STAGE"])}
                  />
                  <Select
                    name="releaseId"
                    label={tr("Release plan (optional)")}
                    options={items(data.releases)}
                    defaultValue={target ?? undefined}
                    key={target ?? ""}
                    optional
                  />
                </QAForm>
                <QAForm
                  pending={pending}
                  onSubmit={submit}
                  action="result.record"
                  title={tr("Record manual result")}
                  disabled={!manualRuns.length || !data.cases.length}
                >
                  <Select
                    name="runId"
                    label={tr("Manual run")}
                    options={items(manualRuns)}
                  />
                  <Select
                    name="caseId"
                    label={tr("Test case")}
                    options={items(data.cases)}
                  />
                  <Select
                    name="status"
                    label={tr("Actual outcome")}
                    options={options(statuses)}
                  />
                  <Text
                    name="evidence"
                    label={tr("Observed evidence (required except skipped)")}
                    multiline
                    optional
                    max={2000}
                  />
                  <Text
                    name="requestId"
                    label={tr("Request ID (optional)")}
                    optional
                    max={36}
                  />
                </QAForm>
              </div>
              <Card className="p-5 space-y-3">
                <h2 className="font-semibold">
                  {tr("Import actual automated report (JSON)")}
                </h2>
                <p className="text-sm text-muted">
                  {tr(
                    "Run an approved local suite, then select its JSON report. Imported evidence is supplied by the user/agent and labelled accordingly.",
                  )}
                </p>
                <form
                  className="space-y-3"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const form = e.currentTarget
                    const fields = new FormData(form)
                    const file = fields.get("report")
                    try {
                      if (
                        !(file instanceof File) ||
                        !file.size ||
                        file.size > 63000
                      )
                        throw new Error(
                          "Select a JSON report smaller than 63 KB",
                        )
                      const report = JSON.parse(await file.text())
                      const releaseId = String(fields.get("releaseId") ?? "")
                      if (
                        await save("report.import", {
                          report,
                          ...(releaseId ? { releaseId } : {}),
                        })
                      )
                        form.reset()
                    } catch (e) {
                      setError(
                        e instanceof Error ? e.message : "Invalid report",
                      )
                    }
                  }}
                >
                  <Field label={tr("Report file")}>
                    <input
                      name="report"
                      type="file"
                      accept=".json,application/json"
                      required
                      className={inputClass}
                    />
                  </Field>
                  <Select
                    name="releaseId"
                    label={tr("Release plan (optional)")}
                    options={items(data.releases)}
                    optional
                  />
                  <Button type="submit" disabled={pending}>
                    {tr("Import report")}
                  </Button>
                </form>
              </Card>
              {data.runs.map((run) => (
                <Item
                  key={run.id}
                  anchorId={run.id}
                  title={run.title}
                  detail={
                    run.source +
                    " · " +
                    run.environment +
                    " · " +
                    nameOf(data.releases, run.release_id)
                  }
                >
                  <Ref id={run.id} />
                  {data.results
                    .filter((r) => r.run_id === run.id)
                    .map((r) => (
                      <div key={r.id} className="border-t border-line pt-3">
                        <div className="flex gap-2 flex-wrap">
                          <p className="font-semibold text-sm">{r.title}</p>
                          <Status value={r.status} />
                        </div>
                        <p className="text-xs text-muted">
                          {nameOf(data.cases, r.case_id)}
                          {r.duration_ms !== null
                            ? " · " + r.duration_ms + tr(" ms")
                            : ""}
                        </p>
                        <Note
                          name={tr("Observed evidence")}
                          value={r.evidence}
                        />
                        {r.request_id && (
                          <>
                            {" "}
                            <Note
                              name={tr("Request ID")}
                              value={r.request_id}
                            />{" "}
                            <TraceLink requestId={r.request_id} />{" "}
                          </>
                        )}
                        <Ref id={r.id} />
                      </div>
                    ))}
                  {!data.results.some((r) => r.run_id === run.id) && (
                    <p className="text-sm text-muted">
                      {tr("No recorded results yet.")}
                    </p>
                  )}
                </Item>
              ))}
            </>
          )}
          {kind === "bugs" && (
            <>
              <QAForm
                pending={pending}
                onSubmit={submit}
                action="bug.create"
                title={tr("Create defect from failed result")}
                disabled={!failed.length}
              >
                <Select
                  name="resultId"
                  label={tr("Failed result")}
                  options={items(failed)}
                />
                <Text name="title" label={tr("Defect title")} />
                <Text
                  name="steps"
                  label={tr("Reproduction steps")}
                  multiline
                  max={4000}
                />
                <Text
                  name="expected"
                  label={tr("Expected")}
                  multiline
                  max={4000}
                />
                <Text name="actual" label={tr("Actual")} multiline max={4000} />
                <Select
                  name="severity"
                  label={tr("Severity")}
                  options={options(severity)}
                />
              </QAForm>
              {data.bugs.map((b) => {
                const original = data.results.find((r) => r.id === b.result_id)
                const retests = data.results.filter(
                  (r) =>
                    original &&
                    r.status === "PASSED" &&
                    r.case_id !== null &&
                    r.case_id === original.case_id &&
                    r.run_id !== original.run_id &&
                    b.fixed_at !== null &&
                    r.created_at > b.fixed_at,
                )
                return (
                  <Item
                    key={b.id}
                    anchorId={b.id}
                    title={b.title}
                    detail={original?.title ?? tr("Failed result")}
                  >
                    <div className="flex gap-2">
                      <Status value={b.status} />
                      <Status value={b.severity} />
                    </div>
                    <Note name={tr("Steps")} value={b.steps} />
                    <Note name={tr("Expected")} value={b.expected} />
                    <Note name={tr("Actual")} value={b.actual} />
                    {original?.request_id && (
                      <Note
                        name={tr("Request ID")}
                        value={original.request_id}
                      />
                    )}
                    <Ref id={b.id} />
                    {b.retest_result_id && (
                      <Note
                        name={tr("Retest result")}
                        value={b.retest_result_id}
                      />
                    )}
                    <form
                      className="space-y-3"
                      onSubmit={(e) =>
                        void submit("bug.status", e, { id: b.id })
                      }
                    >
                      <Select
                        name="status"
                        label={tr("Next status")}
                        options={options(transition[b.status] ?? [])}
                      />
                      <Select
                        name="retestResultId"
                        label={tr("Later passed retest (required to verify)")}
                        options={items(retests)}
                        optional
                      />
                      <p className="text-xs text-muted">
                        {tr(
                          "For a candidate bug marked Fixed, retest the same steps on the newer revision. Record a manual result with its new Request ID. Verify only if the actual result matches the requirement; otherwise reopen the bug.",
                        )}
                      </p>
                      <Button type="submit" disabled={pending}>
                        {tr("Update status")}
                      </Button>
                    </form>
                  </Item>
                )
              })}
            </>
          )}
          {kind === "reports" && (
            <>
              {summary}
              <ReleaseReadiness
                requirements={data.requirements}
                releases={data.releases}
              />
              <Item title={tr("Recorded execution outcomes")}>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {statuses.map((s) => (
                    <div key={s}>
                      <Status value={s} />
                      <p className="text-2xl font-semibold">{count(s)}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted">
                  {tr(
                    "Counts reflect stored manual and imported results only; they are not release confidence.",
                  )}
                </p>
              </Item>
              <Item title={tr("Requirement traceability")}>
                {data.requirements.map((r) => (
                  <p key={r.id} className="text-sm">
                    {r.title}:{" "}
                    {data.cases.filter((c) => c.requirement_id === r.id).length}{" "}
                    {tr("cases")}
                  </p>
                ))}
                {!data.requirements.length && (
                  <p>{tr("No requirements yet.")}</p>
                )}
              </Item>
            </>
          )}
          {kind === "environments" && (
            <>
              <Item
                title={tr("LOCAL · disposable PGlite")}
                detail="Actual local server and isolated automation"
              >
                <p className="text-sm">
                  {tr(
                    "Run pnpm lab:local. Data is discarded when the server stops; all transactions are synthetic. Agent runner creates fresh data per run.",
                  )}
                </p>
              </Item>
              <Item
                title={tr("LOCAL · persistent workspace")}
                detail="Run pnpm lab:workspace"
              >
                <p className="text-sm">
                  {tr(
                    "Your synthetic accounts and QA items survive restart in a local database. Automation still runs against separate disposable data; reports are imported into your workspace.",
                  )}
                </p>
              </Item>
              <Item
                title="QA / STAGE"
                detail="Not configured as separate deployed environments"
              >
                <p className="text-sm">
                  {tr(
                    "Manual runs can record environment declarations; no fabricated deployment or environment checks.",
                  )}
                </p>
              </Item>
            </>
          )}
        </>
      )}
    </div>
  )
}
