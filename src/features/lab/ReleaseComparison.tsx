import { useState } from "react"
import type { ReleaseReport } from "../../../server/release-comparison"
import { useTranslation } from "../../i18n/Language"
import { Badge, Field, inputClass } from "../../components/ui"
import { TraceLink } from "./TraceLink"

type Comparison = NonNullable<ReleaseReport["comparison"]>
type Result = Comparison["rows"][number]["baseline"]
function RecordedOutcome({ result }: { result: Result }) {
  const tr = useTranslation()
  return (
    <div className="space-y-1 text-sm">
      <Badge
        tone={
          result.outcome === "PASSED"
            ? "success"
            : result.outcome === "FAILED"
              ? "danger"
              : "warning"
        }
      >
        {result.outcome === "NOT_RUN" ? tr("Not run") : tr(result.outcome)}
      </Badge>
      {result.latest && (
        <>
          <a
            className="block underline break-words"
            href={"#/test-runs?item=" + result.latest.runId}
          >
            {result.latest.runTitle}
          </a>
          <p className="text-xs text-muted">
            {result.latest.source} ·{" "}
            {result.latest.hasEvidence
              ? tr("Evidence recorded")
              : tr("No evidence recorded")}
          </p>
          {result.latest.requestId && (
            <TraceLink requestId={result.latest.requestId} />
          )}
        </>
      )}
    </div>
  )
}
export function ReleaseComparison({ comparison }: { comparison: Comparison }) {
  const tr = useTranslation()
  const [filter, setFilter] = useState("ALL")
  const labels = {
    REGRESSION: tr("Recorded regression"),
    COVERAGE_GAP: tr("Lost execution coverage"),
    NEW_PASS: tr("New pass"),
    UNCHANGED: tr("Unchanged outcome"),
    OTHER_CHANGE: tr("Other outcome change"),
  }
  const rows = comparison.rows.filter(
    (r) =>
      filter === "ALL" ||
      (filter === "NONPASS"
        ? r.target.outcome !== "PASSED"
        : r.change === filter),
  )
  return (
    <section
      className="border rounded-lg p-3 space-y-3"
      aria-label={tr("Regression comparison")}
    >
      <h3 className="font-semibold">{tr("Regression comparison")}</h3>
      <p className="text-sm text-muted">
        {tr("Baseline release")}: {comparison.baseline.releaseTitle}
      </p>
      <p className="text-xs text-muted">
        {tr(
          "Both releases use the same current requirement scope and declared environment. Outcomes are recorded results, not proof of a code regression or historical scope.",
        )}
      </p>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm">
        {Object.entries(comparison.counts).map(([key, count]) => (
          <div key={key} className="border rounded p-2">
            {labels[(key as keyof typeof labels)]}{" "}
            <strong className="block text-lg">{count}</strong>
          </div>
        ))}
        <div className="border rounded p-2">
          {tr("Target non-passing cases")}{" "}
          <strong className="block text-lg">{comparison.targetNonpass}</strong>
        </div>
      </div>
      <Field label={tr("Comparison filter")}>
        <select
          aria-label={tr("Comparison filter")}
          className={inputClass}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="ALL">{tr("All compared cases")}</option>
          <option value="NONPASS">{tr("Target non-passing cases")}</option>
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      {!rows.length && (
        <p className="text-sm text-muted">
          {tr("No cases match this comparison filter.")}
        </p>
      )}
      {rows.map((row) => (
        <div key={row.caseId} className="border-t pt-3 space-y-2">
          <p className="text-sm text-muted break-words">
            {row.requirementTitle} · {row.priority}
          </p>
          <a
            className="font-medium underline break-words"
            href={"#/test-cases?item=" + row.caseId}
          >
            {row.caseTitle}
          </a>
          <p className="text-sm">{labels[row.change]}</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-semibold">{tr("Baseline result")}</p>
              <RecordedOutcome result={row.baseline} />
            </div>
            <div>
              <p className="text-xs font-semibold">{tr("Target result")}</p>
              <RecordedOutcome result={row.target} />
            </div>
          </div>
        </div>
      ))}
    </section>
  )
}
