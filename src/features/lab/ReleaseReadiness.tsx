import { useState } from "react"
import type { ReleaseReport as Report } from "../../../server/release-comparison"
import { ReleaseComparison } from "./ReleaseComparison"
import { useTranslation } from "../../i18n/Language"
import { Button, Card, Field, inputClass } from "../../components/ui"
import { api, ApiError } from "./client"
import { ErrorText } from "./BankingPages"
import { TraceLink } from "./TraceLink"

type Requirement = {
  id: string
  title: string
  status: string
}
type Release = {
  id: string
  title: string
}
export function ReleaseReadiness({
  requirements,
  releases,
}: {
  requirements: Requirement[]
  releases: Release[]
}) {
  const tr = useTranslation()
  const [releaseId, setReleaseId] = useState("")
  const [baselineId, setBaselineId] = useState("")
  const [environment, setEnvironment] = useState("QA")
  const [chosen, setChosen] = useState<string[]>([])
  const [report, setReport] = useState<Report | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  // A removed or stale selection never silently expands the scope.
  const selected = chosen.filter((id) => requirements.some((r) => r.id === id))
  const validRelease = releases.some((r) => r.id === releaseId)
  const validBaseline =
    !baselineId ||
    (baselineId !== releaseId && releases.some((r) => r.id === baselineId))
  function clearReport() {
    setReport(null)
    setError("")
  }
  async function generate() {
    if (pending || !validRelease || !validBaseline || !selected.length) return
    clearReport()
    setPending(true)
    const query = new URLSearchParams({
      report: "release-readiness",
      releaseId,
      environment,
    })
    for (const id of selected) query.append("requirementId", id)
    if (baselineId) query.set("baselineReleaseId", baselineId)
    try {
      setReport(await api<Report>("/api/qa?" + query))
    } catch (e) {
      setError(
        e instanceof ApiError
          ? `${e.status} ${e.message}`
          : e instanceof Error
            ? e.message
            : tr("Request failed"),
      )
    } finally {
      setPending(false)
    }
  }
  function download() {
    if (!report) return
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    )
    const a = document.createElement("a")
    a.href = url
    a.download = "release-readiness-" + report.releaseId + ".json"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const reasons = {
    DRAFT_REQUIREMENT: tr("A selected requirement is not READY."),
    MISSING_CASES: tr("A selected requirement has no test cases."),
    INCOMPLETE_OR_FAILED: tr(
      "A scoped case failed, was blocked, skipped or not run.",
    ),
    BLOCKING_DEFECT: tr(
      "An unresolved HIGH or CRITICAL defect affects the scope.",
    ),
    UNLINKED_NONPASS: tr("An unlinked non-passing result needs investigation."),
    IMPORTED_PASS: tr(
      "At least one latest pass is imported, not independently verified.",
    ),
    MISSING_EVIDENCE: tr(
      "At least one manual pass has no evidence or Request ID.",
    ),
    OTHER_OPEN_DEFECT: tr("An unresolved lower-severity defect needs review."),
  }
  const decisions = {
    BLOCKED: tr("Release blocked"),
    REVIEW_REQUIRED: tr("Evidence review required"),
    READY_FOR_REVIEW: tr("Ready for human review"),
  }
  const outcomeNames = {
    PASSED: tr("PASSED"),
    FAILED: tr("FAILED"),
    BLOCKED: tr("BLOCKED"),
    SKIPPED: tr("SKIPPED"),
    NOT_RUN: tr("Not run"),
  }
  return (
    <Card className="p-5 space-y-4">
      <h2 className="font-semibold text-lg">
        {tr("Release readiness and coverage")}
      </h2>
      <p className="text-sm text-muted">
        {tr(
          "Select a release, declared test environment and requirements. All their linked cases enter the scope. This read-only report is never deployment approval.",
        )}
      </p>
      <div className="grid md:grid-cols-2 gap-3">
        <Field label={tr("Release plan")}>
          <select
            aria-label={tr("Release plan")}
            className={inputClass}
            value={releaseId}
            disabled={pending}
            onChange={(e) => {
              setReleaseId(e.target.value)
              if (e.target.value === baselineId) setBaselineId("")
              clearReport()
            }}
          >
            <option value="">{tr("Select…")}</option>
            {releases.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label={tr("Test environment")}>
          <select
            aria-label={tr("Test environment")}
            className={inputClass}
            value={environment}
            disabled={pending}
            onChange={(e) => {
              setEnvironment(e.target.value)
              clearReport()
            }}
          >
            {["LOCAL", "QA", "STAGE"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={tr("Baseline release (optional)")}>
        <select
          aria-label={tr("Baseline release (optional)")}
          className={inputClass}
          value={baselineId}
          disabled={pending || !validRelease}
          onChange={(e) => {
            setBaselineId(e.target.value)
            clearReport()
          }}
        >
          <option value="">{tr("None")}</option>
          {releases
            .filter((r) => r.id !== releaseId)
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
        </select>
      </Field>
      <fieldset className="space-y-2" disabled={pending}>
        <legend className="font-medium text-sm">
          {tr("Requirements in scope")} ({selected.length}/{requirements.length}
          )
        </legend>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="secondary"
            disabled={!requirements.length || pending}
            onClick={() => {
              setChosen(requirements.map((r) => r.id))
              clearReport()
            }}
          >
            {tr("Select all requirements")}
          </Button>
          <Button
            variant="secondary"
            disabled={!selected.length || pending}
            onClick={() => {
              setChosen([])
              clearReport()
            }}
          >
            {tr("Clear selection")}
          </Button>
        </div>
        {!requirements.length && (
          <p className="text-sm text-muted">{tr("No requirements yet.")}</p>
        )}
        <div className="max-h-48 overflow-auto space-y-1">
          {requirements.map((r) => (
            <label key={r.id} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={selected.includes(r.id)}
                onChange={(e) => {
                  setChosen(
                    e.target.checked
                      ? [...selected, r.id]
                      : selected.filter((id) => id !== r.id),
                  )
                  clearReport()
                }}
              />
              <span>
                {r.title} · {r.status}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={
            pending || !validRelease || !validBaseline || !selected.length
          }
          onClick={() => void generate()}
        >
          {tr("Generate release report")}
        </Button>
        {report && (
          <Button variant="secondary" onClick={download}>
            {tr("Download evidence JSON")}
          </Button>
        )}
      </div>
      {pending && (
        <p role="status" className="text-sm">
          {tr("Checking availability…")}
        </p>
      )}
      <ErrorText message={error} />
      {report && (
        <div className="space-y-4" aria-live="polite">
          <div className="border rounded-lg p-3 space-y-2">
            <h3 className="font-semibold">{decisions[report.decision]}</h3>
            <p className="text-sm">
              {report.releaseTitle} · {report.environment} ·{" "}
              {new Date(report.generatedAt).toLocaleString()}
            </p>
            <p className="text-sm">
              {tr("Requirement coverage")}: {report.summary.covered}/
              {report.summary.requirements} · {tr("Test cases")}:{" "}
              {report.summary.plannedCases} · {tr("Runs")}:{" "}
              {report.summary.matchingRuns}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
              {Object.entries(report.summary.counts).map(([status, count]) => (
                <div key={status} className="border rounded p-2">
                  <p>{outcomeNames[(status as keyof typeof outcomeNames)]}</p>
                  <p className="font-semibold text-lg">{count}</p>
                </div>
              ))}
            </div>
            <p className="text-sm text-muted">
              {tr("Unlinked results")}: {report.summary.unmappedResults} ·{" "}
              {tr("Outside-scope results")}: {report.summary.excludedResults} ·{" "}
              {tr("Open defects")}: {report.summary.unresolvedDefects}
            </p>
            {!!report.blockers.length && (
              <ul className="list-disc pl-5 text-sm text-danger">
                {report.blockers.map((code) => (
                  <li key={code}>{reasons[code]}</li>
                ))}
              </ul>
            )}
            {!!report.review.length && (
              <ul className="list-disc pl-5 text-sm">
                {report.review.map((code) => (
                  <li key={code}>{reasons[code]}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted">
              {tr(
                "The environment is declared by the tester. Results and evidence are not independently signed release approval.",
              )}
            </p>
          </div>
          {report.comparison && (
            <ReleaseComparison comparison={report.comparison} />
          )}
          <h3 className="font-semibold">
            {tr("Requirement traceability matrix")}
          </h3>
          {report.matrix.map((req) => (
            <div key={req.id} className="border rounded-lg p-3 space-y-2">
              <a
                className="font-medium underline"
                href={"#/requirements?item=" + req.id}
              >
                {req.title}
              </a>
              <span className="ml-2 text-xs text-muted">{req.status}</span>
              {!req.cases.length && (
                <p className="text-sm">{tr("No linked test cases.")}</p>
              )}
              {req.cases.map((c) => (
                <div
                  key={c.id}
                  className="border-t pt-2 text-sm flex flex-wrap gap-x-3 gap-y-1 items-baseline"
                >
                  <a className="underline" href={"#/test-cases?item=" + c.id}>
                    {c.title}
                  </a>
                  <span>
                    {c.priority} · {outcomeNames[c.outcome]}
                  </span>
                  {c.latest && (
                    <>
                      <a
                        className="underline"
                        href={"#/test-runs?item=" + c.latest.runId}
                      >
                        {c.latest.runTitle}
                      </a>
                      <span>{c.latest.source}</span>
                      {c.latest.requestId && (
                        <TraceLink requestId={c.latest.requestId} />
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          ))}
          {!!report.defects.length && (
            <div className="space-y-2">
              <h3 className="font-semibold">
                {tr("Unresolved scoped defects")}
              </h3>
              {report.defects.map((b) => (
                <div key={b.id} className="text-sm">
                  <a className="underline" href={"#/bugs?item=" + b.id}>
                    {b.title}
                  </a>{" "}
                  · {b.severity} · {b.status}
                </div>
              ))}
            </div>
          )}
          {!!report.unmappedNonpass.length && (
            <div className="space-y-2">
              <h3 className="font-semibold">
                {tr("Unlinked non-passing results")}
              </h3>
              {report.unmappedNonpass.map((r) => (
                <div key={r.id} className="text-sm">
                  <a className="underline" href={"#/test-runs?item=" + r.runId}>
                    {r.title}
                  </a>{" "}
                  · {r.outcome}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
