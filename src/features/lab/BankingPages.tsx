import { useWorkspaceTarget } from "./useWorkspaceTarget"
import { TraceLink } from "./TraceLink"
import { useTranslation } from "../../i18n/Language"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { BankResetPanel } from "./BankResetPanel"
import { ArrowRight, Send, RefreshCw } from "lucide-react"
import {
  Button,
  Card,
  Field,
  inputClass,
  PageHeader,
  Badge,
} from "../../components/ui"
import {
  api,
  money,
  type AccountsPayload,
  type Audit,
  type Transaction,
  type Transfer,
} from "./client"

export function useRead<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      setData(await api<T>(path))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed")
    } finally {
      setLoading(false)
    }
  }, [path])
  useEffect(() => {
    void reload()
  }, [reload])
  return { data, error, loading, reload }
}
export function ErrorText({ message }: { message: string }) {
  const tr = useTranslation()
  return message ? (
    <p
      role="alert"
      className="rounded-xl bg-danger-soft p-3 text-sm text-danger"
    >
      {tr(message)}
    </p>
  ) : null
}
type RefreshProps = {
  fn: () => void
  loading: boolean
}
function Refresh({ fn, loading }: RefreshProps) {
  const tr = useTranslation()

  return (
    <Button variant="secondary" onClick={fn} disabled={loading}>
      <RefreshCw size={16} /> {tr("Refresh")}
    </Button>
  )
}

export function LiveAccounts({
  overview = false,
  onTransfer,
  onSprint,
}: {
  overview?: boolean
  onTransfer?: () => void
  onSprint?: () => void
}) {
  const tr = useTranslation()

  const { data, error, loading, reload } =
    useRead<AccountsPayload>("/api/accounts")
  useWorkspaceTarget(Boolean(data) && !loading)
  const [bankGeneration, setBankGeneration] = useState(0)
  async function refreshAfterReset() {
    await reload()
    setBankGeneration((generation) => generation + 1)
  }
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={tr("Live training bank")}
        title={overview ? tr("Overview") : tr("Accounts")}
        description={tr(
          "Your private synthetic accounts. Balances are read from PostgreSQL.",
        )}
        actions={
          <>
            <Refresh fn={reload} loading={loading} />
            {onTransfer && (
              <Button onClick={onTransfer}>
                {tr("Send money")} <ArrowRight size={16} />
              </Button>
            )}
          </>
        }
      />
      {overview && onSprint && (
        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">{tr("Ready to test?")}</h2>
            <p className="text-sm text-muted">
              {tr(
                "Start a practical QA sprint with clear tasks and links to tools.",
              )}
            </p>
          </div>
          <Button onClick={onSprint}>
            {tr("Guided QA sprint")} <ArrowRight size={16} />
          </Button>
        </Card>
      )}
      <ErrorText message={error} />
      {loading && <p role="status">{tr("Loading accounts…")}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {data?.accounts.map((a) => (
          <Card className="p-6 scroll-mt-20" key={a.id} id={"item-" + a.id}>
            <div className="flex justify-between">
              <h2 className="font-semibold">{tr("Training account")}</h2>
              <Badge tone={a.status === "ACTIVE" ? "success" : "warning"}>
                {a.status}
              </Badge>
            </div>
            <p className="mt-4 font-display text-3xl">
              {money(a.balance, a.currency)}
            </p>
            <p className="mt-2 text-sm">
              {tr("Available:")} {money(a.available_balance, a.currency)}
            </p>
            <code className="mt-4 block break-all text-xs text-muted">
              {a.id}
            </code>
          </Card>
        ))}
      </div>
      {data && data.accounts.length === 0 && <p>{tr("No accounts found.")}</p>}
      {overview && <LiveTransactions key={bankGeneration} compact />}
      {overview && <BankResetPanel onReset={refreshAfterReset} />}
    </div>
  )
}

export function LiveTransfer() {
  const tr = useTranslation()

  const { data, error, loading, reload } =
    useRead<AccountsPayload>("/api/accounts")
  const [source, setSource] = useState("")
  const [destination, setDestination] = useState("")
  const [amount, setAmount] = useState("10.00")
  const [description, setDescription] = useState("Practice transfer")
  const [result, setResult] = useState<Transfer | null>(null)
  const [failure, setFailure] = useState("")
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  const key = useRef(crypto.randomUUID())
  const src =
    source || data?.accounts.find((a) => a.currency === "EUR")?.id || ""
  const dst = destination || data?.recipients[0]?.id || ""
  function resetKey() {
    key.current = crypto.randomUUID()
    setResult(null)
    setFailure("")
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setFailure("")
    try {
      setResult(
        await api<Transfer>("/api/transfers", {
          method: "POST",
          body: JSON.stringify({
            sourceAccountId: src,
            destinationAccountId: dst,
            amount,
            description,
            idempotencyKey: key.current,
          }),
        }),
      )
      await reload()
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Request failed")
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={tr("Secure synthetic transfer")}
        title={tr("Send money")}
        description={tr(
          "Transfers are persisted atomically; retries reuse the same idempotency key.",
        )}
        actions={<Refresh fn={reload} loading={loading} />}
      />
      <ErrorText message={error || failure} />
      <Card className="max-w-3xl p-6 md:p-8">
        <form className="space-y-5" onSubmit={submit}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={tr("From account")}>
              <select
                className={inputClass}
                value={src}
                disabled={pending}
                onChange={(e) => {
                  setSource(e.target.value)
                  resetKey()
                }}
              >
                {data?.accounts
                  .filter((a) => a.currency === "EUR")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {money(a.available_balance, a.currency)} {tr("available")}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={tr("Recipient")}>
              <select
                className={inputClass}
                value={dst}
                disabled={pending}
                onChange={(e) => {
                  setDestination(e.target.value)
                  resetKey()
                }}
              >
                {data?.recipients.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.currency}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label={tr("Amount (EUR)")}>
            <input
              className={inputClass}
              value={amount}
              inputMode="decimal"
              disabled={pending}
              onChange={(e) => {
                setAmount(e.target.value)
                resetKey()
              }}
              required
            />
          </Field>
          <Field label={tr("Reference")}>
            <input
              className={inputClass}
              value={description}
              maxLength={200}
              disabled={pending}
              onChange={(e) => {
                setDescription(e.target.value)
                resetKey()
              }}
            />
          </Field>
          <div className="rounded-xl bg-canvas p-3 text-xs">
            <span className="font-semibold">{tr("Idempotency key")}</span>
            <code className="block break-all">{key.current}</code>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={pending || loading || !src || !dst}>
              <Send size={16} />
              {pending
                ? tr("Sending…")
                : result
                  ? tr("Replay same request")
                  : tr("Send transfer")}
            </Button>
            {result && (
              <Button type="button" variant="secondary" onClick={resetKey}>
                {tr("New transfer")}
              </Button>
            )}
          </div>
        </form>
      </Card>
      {result && (
        <Card className="p-6">
          <h2 role="status" className="font-semibold text-success">
            {result.status}{" "}
            {result.replayed ? tr("(replayed, no second debit)") : ""}
          </h2>
          <p className="mt-2">{money(result.amount, result.currency)}</p>
          <code className="mt-2 block break-all text-xs">{result.id}</code>
        </Card>
      )}
    </div>
  )
}

export function LiveTransactions({ compact = false }: { compact?: boolean }) {
  const tr = useTranslation()

  const { data, error, loading, reload } =
    useRead<Transaction[]>("/api/transactions")
  return (
    <div className="space-y-4">
      <PageHeader
        title={compact ? tr("Recent activity") : tr("Transactions")}
        description={tr(
          "Ledger rows returned by the backend for your accounts only.",
        )}
        actions={<Refresh fn={reload} loading={loading} />}
      />
      <ErrorText message={error} />
      {loading && <p role="status">{tr("Loading transactions…")}</p>}
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="p-4">{tr("Date")}</th>
              <th>{tr("Type")}</th>
              <th>{tr("Amount")}</th>
              <th>{tr("Balance after")}</th>
              <th>{tr("Reference")}</th>
            </tr>
          </thead>
          <tbody>
            {(compact ? data?.slice(0, 5) : data)?.map((t) => (
              <tr key={t.id} className="border-b border-line">
                <td className="p-4">
                  {new Date(t.created_at).toLocaleString()}
                </td>
                <td>
                  {t.type} · {t.direction}
                </td>
                <td>{money(t.amount, t.currency)}</td>
                <td>{money(t.balance_after, t.currency)}</td>
                <td className="break-all text-xs">
                  {t.reference ?? t.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && (
          <p className="p-4">{tr("No transactions yet.")}</p>
        )}
      </Card>
    </div>
  )
}

export function LiveLogs() {
  const tr = useTranslation()

  const [requestId, setRequestId] = useState("")
  const [action, setAction] = useState("")
  const [path, setPath] = useState("/api/logs")
  const { data, error, loading, reload } = useRead<Audit[]>(path)
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tr("Backend QA")}
        title={tr("Audit logs")}
        description={tr(
          "Match the X-Request-ID from a successful transfer with the stored audit event.",
        )}
        actions={<Refresh fn={reload} loading={loading} />}
      />
      <Card className="p-4">
        <form
          className="grid gap-3 md:grid-cols-[2fr_1fr_auto_auto] md:items-end"
          onSubmit={(e) => {
            e.preventDefault()
            setPath(
              "/api/logs?" +
                new URLSearchParams({
                  requestId: requestId.trim(),
                  action: action.trim(),
                }),
            )
          }}
        >
          <Field label={tr("Request or source correlation ID")}>
            <input
              className={inputClass}
              value={requestId}
              onChange={(e) => setRequestId(e.target.value)}
              placeholder="UUID"
            />
          </Field>
          <Field label={tr("Exact action")}>
            <input
              className={inputClass}
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder="EVENT_RETRY"
            />
          </Field>
          <Button type="submit">{tr("Filter logs")}</Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setRequestId("")
              setAction("")
              setPath("/api/logs")
            }}
          >
            {tr("Clear filter")}
          </Button>
        </form>
      </Card>
      <ErrorText message={error} />
      {loading && <p role="status">{tr("Loading logs…")}</p>}
      {data?.length === 0 && <p>{tr("No audit events yet.")}</p>}
      {data?.map((log) => (
        <Card className="p-4" key={log.id}>
          <p className="font-semibold">
            {log.action} · {new Date(log.created_at).toLocaleString()}
          </p>
          <p className="text-xs break-all">{log.entity_id}</p>
          <TraceLink requestId={log.metadata.requestId} />
          <pre className="mt-2 overflow-x-auto text-xs">
            {JSON.stringify(log.metadata, null, 2)}
          </pre>
        </Card>
      ))}
    </div>
  )
}
