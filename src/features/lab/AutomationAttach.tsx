import { useEffect, useState } from "react"
import { Button, Card, inputClass } from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import { api } from "./client"

type Choice = {
  id: string
  title: string
}
type QaChoices = {
  cases: Choice[]
  releases: Choice[]
}
type Attached = {
  id: string
  resultId: string
  resultStatus: string
  replayed?: boolean
}
export function AutomationAttach({ runId }: { runId: string }) {
  const tr = useTranslation()
  const [choices, setChoices] = useState<QaChoices | null>(null)
  const [caseId, setCaseId] = useState("")
  const [releaseId, setReleaseId] = useState("")
  const [receipt, setReceipt] = useState<Attached | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => {
    let active = true
    void api<QaChoices>("/api/qa")
      .then((v) => {
        if (active) setChoices(v)
      })
      .catch((e) => {
        if (active) setError(String(e.message))
      })
    return () => {
      active = false
    }
  }, [])
  async function attach() {
    setBusy(true)
    setError("")
    try {
      setReceipt(
        await api<Attached>("/api/qa", {
          method: "POST",
          body: JSON.stringify({
            action: "automation.import",
            runId,
            caseId,
            ...(releaseId ? { releaseId } : {}),
          }),
        }),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card className="p-4 space-y-2">
      <h3 className="font-semibold">{tr("Attach automation evidence")}</h3>
      <p className="text-sm text-muted">
        {tr(
          "Attach the completed server-recorded report to an existing test case. Its result is calculated from the assertions, not entered manually. Partial results are blocked.",
        )}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {tr(error)}
        </p>
      )}
      {receipt ? (
        <p role="status" className="text-sm">
          {tr("Evidence attached")}: {receipt.resultStatus} ·{" "}
          <a
            className="underline text-accent-strong"
            href={"#/test-runs?item=" + encodeURIComponent(receipt.id)}
          >
            {tr("Open QA run")}
          </a>
        </p>
      ) : (
        <>
          <label className="block text-sm">
            {tr("Test case")}
            <select
              aria-label={tr("Automation test case")}
              value={caseId}
              onChange={(e) => setCaseId(e.target.value)}
              className={inputClass + " mt-1"}
              disabled={busy}
            >
              <option value="">{tr("Select case")}</option>
              {choices?.cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            {tr("Release")}
            <select
              aria-label={tr("Automation release")}
              value={releaseId}
              onChange={(e) => setReleaseId(e.target.value)}
              className={inputClass + " mt-1"}
              disabled={busy}
            >
              <option value="">{tr("No release")}</option>
              {choices?.releases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <Button disabled={busy || !caseId} onClick={() => void attach()}>
            {tr("Attach report")}
          </Button>
          {!choices?.cases.length && (
            <a className="block text-sm underline" href="#/test-cases">
              {tr("Create a test case first")}
            </a>
          )}
        </>
      )}
    </Card>
  )
}
