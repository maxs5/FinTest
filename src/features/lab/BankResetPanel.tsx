import { useTranslation } from "../../i18n/Language"
import { useRef, useState, type FormEvent } from "react"
import { Button, Card, Field, inputClass } from "../../components/ui"
import { api } from "./client"

type ResetResult = {
  resetId: string
  replayed: boolean
}

export function BankResetPanel({ onReset }: { onReset: () => Promise<void> }) {
  const tr = useTranslation()

  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<ResetResult | null>(null)
  const key = useRef("")
  const inFlight = useRef(false)

  function begin() {
    if (!key.current) key.current = crypto.randomUUID()
    setOpen(true)
    setConfirmation("")
    setError("")
    setResult(null)
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (confirmation !== "RESET" || inFlight.current) return
    inFlight.current = true
    setPending(true)
    setError("")
    try {
      const receipt = await api<ResetResult>("/api/reset", {
        method: "POST",
        body: JSON.stringify({
          confirmation: "RESET_BANK",
          idempotencyKey: key.current,
        }),
      })
      key.current = ""
      setResult(receipt)
      setOpen(false)
      await onReset()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reset failed")
      // A retry uses the same key even if the previous response was lost.
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }
  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold">{tr("Reset training bank")}</h2>
      <p className="text-sm text-muted">
        {tr(
          "Start with a new EUR 100000 account and empty recipient balance. Cards, payments, transfers, exchange history, and active scenarios are cleared. Your login, requirements, test cases, runs, bugs, releases and audit evidence are preserved. Previous account and card IDs stop working.",
        )}
      </p>
      {!open && (
        <Button variant="danger" onClick={begin}>
          {tr("Reset bank data")}
        </Button>
      )}
      {open && (
        <form className="space-y-3" onSubmit={submit}>
          <Field label={tr("Type RESET to confirm")}>
            <input
              className={inputClass}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              disabled={pending}
              autoComplete="off"
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="danger"
              disabled={pending || confirmation !== "RESET"}
            >
              {pending ? tr("Resetting…") : tr("Confirm bank reset")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setOpen(false)
                setConfirmation("")
                setError("")
              }}
            >
              {tr("Cancel")}
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {tr(error)}
          {tr(". Retry the same reset to verify its outcome.")}
        </p>
      )}
      {result && (
        <p role="status" className="text-sm text-success">
          {result.replayed
            ? tr("Previous reset confirmed.")
            : tr("Training bank reset.")}{" "}
          {tr("QA documentation preserved.")}
        </p>
      )}
    </Card>
  )
}
