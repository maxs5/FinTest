import { useState } from "react"
import { z } from "zod"
import { Badge, Card, Field, inputClass } from "../../components/ui"
import { useTranslation } from "../../i18n/Language"

const measure = z.number().finite().nonnegative().nullable()
const performanceReport = z.object({
  suite: z.literal("performance"),
  environment: z.literal("local-disposable-pglite"),
  status: z.enum(["passed", "failed"]),
  performanceEvidence: z.object({
    engine: z.literal("grafana-k6"),
    version: z.string().max(160),
    profile: z.object({
      name: z.enum(["smoke", "load"]),
      vus: z.number().int().min(1).max(5),
      iterations: z.number().int().min(1).max(10),
      expectedRequests: z.number().int().min(1).max(100),
    }),
    metrics: z.object({
      requests: measure,
      iterations: measure,
      rps: measure,
      p95Ms: measure,
      p99Ms: measure,
      httpErrorRate: measure,
      checkRate: measure,
      accountsP95Ms: measure,
      ledgerP95Ms: measure,
    }),
    observedChecks: z
      .array(
        z.object({
          name: z.string().max(100),
          passes: measure,
          fails: measure,
        }),
      )
      .max(20),
  }),
})
type PerformanceReport = z.infer<typeof performanceReport>
export function PerformanceLab() {
  const tr = useTranslation()
  const [report, setReport] = useState<PerformanceReport | null>(null)
  const [invalid, setInvalid] = useState(false)
  async function load(file: File | undefined) {
    setReport(null)
    setInvalid(false)
    if (!file) return
    try {
      if (!file.size || file.size > 63000) throw Error("Invalid report")
      setReport(performanceReport.parse(JSON.parse(await file.text())))
    } catch {
      setInvalid(true)
    }
  }
  const format = (n: number | null, digits = 2) =>
    n === null ? "—" : n.toFixed(digits)
  const evidence = report?.performanceEvidence
  return (
    <Card className="p-5 space-y-3" id="performance-lab">
      <h2 className="font-semibold">{tr("Performance lab · k6")}</h2>
      <p className="text-sm">
        {tr(
          "Run real bounded HTTP load locally against a fresh disposable bank. This website never sends load to the cloud API.",
        )}
      </p>
      <p className="text-xs text-muted">
        {tr(
          "Install official k6 locally and project dependencies. Smoke: 1 VU × 5 iterations; load: 5 VUs × 10 iterations; two reads per iteration.",
        )}
      </p>
      <div className="space-y-1 rounded bg-canvas p-3 text-xs break-all">
        <code className="block">pnpm --silent qa:performance smoke</code>
        <code className="block">
          pnpm --silent qa:agent run performance &gt; qa-performance-report.json
        </code>
      </div>
      <a
        className="text-sm underline"
        href="https://github.com/maxs5/FinTest/blob/feat/fin-test-performance-lab/docs/performance-lab.md"
        target="_blank"
        rel="noreferrer"
      >
        {tr("Performance setup and exercises")}
      </a>
      <Field label={tr("Load local k6 JSON report")}>
        <input
          type="file"
          aria-label={tr("Load local k6 JSON report")}
          accept=".json,application/json"
          className={inputClass}
          onChange={(e) => void load(e.target.files?.[0])}
        />
      </Field>
      {invalid && (
        <p role="alert" className="text-danger text-sm">
          {tr("Invalid or incomplete performance report.")}
        </p>
      )}
      {report && evidence && (
        <div className="space-y-3" aria-live="polite">
          <Badge tone="neutral">
            {tr("Supplied report · not independently verified")}
          </Badge>
          <p className="text-sm">
            {evidence.profile.name} · {evidence.profile.vus} VU ·{" "}
            {evidence.profile.expectedRequests} {tr("Expected requests")} ·{" "}
            {report.status.toUpperCase()}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
            {[
              [tr("HTTP requests"), format(evidence.metrics.requests, 0)],
              ["RPS", format(evidence.metrics.rps)],
              ["p95 (ms)", format(evidence.metrics.p95Ms)],
              ["p99 (ms)", format(evidence.metrics.p99Ms)],
              [
                tr("HTTP error rate"),
                evidence.metrics.httpErrorRate === null
                  ? "—"
                  : format(evidence.metrics.httpErrorRate * 100) + "%",
              ],
              [
                tr("Check success rate"),
                evidence.metrics.checkRate === null
                  ? "—"
                  : format(evidence.metrics.checkRate * 100) + "%",
              ],
              ["Accounts p95 (ms)", format(evidence.metrics.accountsP95Ms)],
              ["Ledger p95 (ms)", format(evidence.metrics.ledgerP95Ms)],
            ].map(([label, n]) => (
              <div key={label} className="border rounded p-2">
                <p>{label}</p>
                <strong className="text-lg">{n}</strong>
              </div>
            ))}
          </div>
          {evidence.observedChecks.map((c, i) => (
            <p className="text-xs break-words" key={i}>
              {c.name}: {c.passes ?? "—"} ✓ / {c.fails ?? "—"} ✗
            </p>
          ))}
          <a className="text-sm underline" href="#/test-runs">
            {tr("Import report into QA workspace")}
          </a>
        </div>
      )}
      <p className="text-xs text-muted">
        {tr(
          "Local PGlite measurements are practice results, not production capacity or service-level guarantees.",
        )}
      </p>
    </Card>
  )
}
