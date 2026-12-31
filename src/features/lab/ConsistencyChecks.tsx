import { useState } from "react"
import { Button, Card } from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import type { ConsistencyReport } from "../../../shared/qa-checks"
import { api } from "./client"

const descriptions: Record<string, string> = {
  "ACCOUNT-LEDGER":
    "Balance and available balance equal the sum of completed credits minus debits.",
  "TRANSFER-LEDGER":
    "Each completed transfer has exactly one matching debit and credit.",
  "PAYMENT-LEDGER": "Each completed payment has one exact debit.",
  "FX-LEDGER":
    "Fixed exchange rate, fee, received amount and both ledger entries agree.",
  "EVENT-DELIVERY":
    "Events have a correlated source audit; processed events have an owned notification.",
}
export function ConsistencyChecks() {
  const tr = useTranslation()
  const [report, setReport] = useState<ConsistencyReport | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function run() {
    setPending(true)
    setError("")
    setReport(null)
    try {
      setReport(await api<ConsistencyReport>("/api/qa-checks"))
    } catch (e) {
      setError(e instanceof Error ? e.message : "SERVICE_UNAVAILABLE")
    } finally {
      setPending(false)
    }
  }
  function download() {
    if (!report) return
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    )
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = "consistency-" + report.runId + ".json"
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold">{tr("Bank consistency checks")}</h2>
      <p className="text-sm text-muted">
        {tr(
          "Run read-only SQL assertions against your own current bank data. No transactions are created. Missing operations are skipped; this is not a full regression.",
        )}
      </p>
      <div className="flex gap-2 flex-wrap">
        <Button onClick={() => void run()} disabled={pending}>
          {tr(pending ? "Checking bank data…" : "Run consistency checks")}
        </Button>
        {report && (
          <Button onClick={download}>{tr("Download evidence JSON")}</Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-red-600">
          {tr(error)}
        </p>
      )}
      {report && (
        <div className="space-y-2" aria-live="polite">
          <p className="font-semibold">
            {tr(report.status)} · {report.checks.length} {tr("checks")}
          </p>
          <p className="text-xs text-muted">
            {report.capturedAt} · {tr("Maximum rows per check:")}{" "}
            {report.rowLimit}
          </p>
          {report.checks.map((c) => (
            <div key={c.id} className="border rounded-md p-3">
              <p className="font-medium">
                {c.id} · {tr(c.status)}
              </p>
              <p className="text-xs text-muted">
                {tr(descriptions[c.id] ?? c.id)}
              </p>
              <p className="text-sm">
                {tr("Records checked:")} {c.observed} · {tr("Issues:")}{" "}
                {c.issueCount} · {c.durationMs} ms
              </p>
              {c.truncated && (
                <p className="text-xs">
                  {tr("Partial sample: more records exist.")}
                </p>
              )}
              {c.issueIds.length > 0 && (
                <p className="text-xs break-all">{c.issueIds.join(", ")}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
