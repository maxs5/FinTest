import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  Button,
  Card,
  Field,
  inputClass,
  PageHeader,
  Badge,
} from "../../components/ui"
import { api, money, type AccountsPayload, ApiError } from "./client"
import { useRead, ErrorText } from "./BankingPages"

type BankCard = {
  id: string
  account_id: string
  last4: string
  status: string
  currency: string
  spending_limit: string
  daily_spent: string
}
type Payment = {
  id: string
  card_id: string
  merchant_name: string
  amount: string
  currency: string
  status: string
  replayed?: boolean
  created_at: string
}
type Exchange = {
  id: string
  amount: string
  received: string
  fee: string
  rate: string
  replayed?: boolean
}
type ExchangeData = {
  quote: {
    rate: string
    fee_rate: string
  }
  history: Exchange[]
}
type Scenario = { mode: string }
function errorMessage(error: unknown) {
  if (error instanceof ApiError)
    return (
      error.status +
      " " +
      error.message +
      (error.requestId ? " · " + error.requestId : "")
    )
  return error instanceof Error ? error.message : "Request failed"
}
function post<T>(path: string, body: Record<string, unknown>) {
  return api<T>(path, { method: "POST", body: JSON.stringify(body) })
}

export function LiveCards() {
  const cards = useRead<BankCard[]>("/api/cards"),
    accounts = useRead<AccountsPayload>("/api/accounts")
  const [account, setAccount] = useState(""),
    [limit, setLimit] = useState("100.00"),
    [pending, setPending] = useState(false),
    [error, setError] = useState("")
  const choice = account || accounts.data?.accounts[0]?.id || ""
  async function action(body: Record<string, unknown>) {
    if (pending) return
    setPending(true)
    setError("")
    try {
      await post("/api/cards", body)
      await cards.reload()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Live training bank"
        title="Virtual cards"
        description="Issue a synthetic card, change its daily spending limit, freeze and unfreeze it. No real payment network."
      />
      <ErrorText message={error || cards.error || accounts.error} />
      <Card className="p-5">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void action({ action: "create", accountId: choice, limit })
          }}
        >
          <Field label="Account">
            <select
              aria-label="Card account"
              className={inputClass}
              value={choice}
              onChange={(e) => setAccount(e.target.value)}
            >
              {accounts.data?.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {money(a.balance, a.currency)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Daily spending limit">
            <input
              aria-label="Daily spending limit"
              className={inputClass}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              inputMode="decimal"
              required
            />
          </Field>
          <Button type="submit" disabled={pending || !choice}>
            Create virtual card
          </Button>
        </form>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {cards.data?.map((c) => (
          <Card key={c.id} className="p-5">
            <div className="flex justify-between">
              <h2 className="font-semibold">Virtual •••• {c.last4}</h2>
              <Badge tone={c.status === "ACTIVE" ? "success" : "warning"}>
                {c.status}
              </Badge>
            </div>
            <p className="mt-3 text-sm">
              Spent today (UTC): {money(c.daily_spent, c.currency)}
            </p>
            <p className="text-sm">
              Daily limit: {money(c.spending_limit, c.currency)}
            </p>
            <code className="my-3 block break-all text-xs">{c.id}</code>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={pending || c.status === "CLOSED"}
                onClick={() =>
                  void action({
                    action: c.status === "ACTIVE" ? "freeze" : "unfreeze",
                    cardId: c.id,
                  })
                }
              >
                {c.status === "ACTIVE" ? "Freeze" : "Unfreeze"}
              </Button>
              <Button
                variant="secondary"
                disabled={pending || c.status === "CLOSED"}
                onClick={() =>
                  void action({ action: "limit", cardId: c.id, limit })
                }
              >
                Set limit to {limit || "…"}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {cards.data?.length === 0 && (
        <p>No cards yet. Create your first virtual card.</p>
      )}
    </div>
  )
}

export function LivePayments() {
  const cards = useRead<BankCard[]>("/api/cards"),
    history = useRead<Payment[]>("/api/payments")
  const [card, setCard] = useState(""),
    [merchant, setMerchant] = useState("Demo merchant"),
    [amount, setAmount] = useState("10.00"),
    [result, setResult] = useState<Payment | null>(null),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false)
  const key = useRef(crypto.randomUUID()),
    flight = useRef(false)
  const selected = card || cards.data?.[0]?.id || ""
  function reset() {
    key.current = crypto.randomUUID()
    setResult(null)
    setError("")
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (flight.current) return
    flight.current = true
    setPending(true)
    setError("")
    try {
      setResult(
        await post("/api/payments", {
          cardId: selected,
          merchant,
          amount,
          idempotencyKey: key.current,
        }),
      )
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      await Promise.all([history.reload(), cards.reload()])
      flight.current = false
      setPending(false)
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Live training bank"
        title="Payments"
        description="Test daily limits, frozen cards, balances and repeated submissions with the same idempotency key."
      />
      <ErrorText message={error || cards.error || history.error} />
      <Card className="p-5">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Card">
            <select
              aria-label="Payment card"
              className={inputClass}
              value={selected}
              disabled={pending}
              onChange={(e) => {
                setCard(e.target.value)
                reset()
              }}
            >
              {cards.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  •••• {c.last4} · {c.currency} · {c.status}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Merchant">
            <input
              aria-label="Merchant"
              className={inputClass}
              value={merchant}
              disabled={pending}
              onChange={(e) => {
                setMerchant(e.target.value)
                reset()
              }}
              required
            />
          </Field>
          <Field label="Amount">
            <input
              aria-label="Payment amount"
              className={inputClass}
              value={amount}
              disabled={pending}
              onChange={(e) => {
                setAmount(e.target.value)
                reset()
              }}
              inputMode="decimal"
              required
            />
          </Field>
          <code className="block break-all text-xs">Key: {key.current}</code>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending || !selected}>
              {pending
                ? "Sending…"
                : result || error
                  ? "Retry same payment"
                  : "Make payment"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={reset}
            >
              New payment
            </Button>
          </div>
          {!selected && <p>Create a card first in Cards.</p>}
        </form>
      </Card>
      {result && (
        <Card className="p-4">
          <p role="status">
            {result.status} · {money(result.amount, result.currency)}{" "}
            {result.replayed ? "(replay: no second debit)" : ""}
          </p>
          <code className="text-xs break-all">{result.id}</code>
        </Card>
      )}
      <h2 className="font-semibold">Payment history (actual records)</h2>
      {history.data?.map((p) => (
        <Card className="p-4" key={p.id}>
          <p className="font-semibold">
            {p.merchant_name} · {money(p.amount, p.currency)}
          </p>
          <p>{p.status}</p>
          <code className="text-xs break-all">{p.id}</code>
        </Card>
      ))}
    </div>
  )
}

export function LiveExchange() {
  const accounts = useRead<AccountsPayload>("/api/accounts"),
    data = useRead<ExchangeData>("/api/exchange")
  const [amount, setAmount] = useState("100.00"),
    [result, setResult] = useState<Exchange | null>(null),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false)
  const key = useRef(crypto.randomUUID()),
    flight = useRef(false)
  const source = accounts.data?.accounts.find((a) => a.currency === "EUR")
  function reset() {
    key.current = crypto.randomUUID()
    setResult(null)
    setError("")
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!source || flight.current) return
    flight.current = true
    setPending(true)
    setError("")
    try {
      setResult(
        await post("/api/exchange", {
          sourceAccountId: source.id,
          amount,
          idempotencyKey: key.current,
        }),
      )
      await Promise.all([data.reload(), accounts.reload()])
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      flight.current = false
      setPending(false)
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Live training bank"
        title="Exchange EUR → USD"
        description="Deterministic training rate, 1% fee rounded in EUR, then USD credited to your own account. Actual backend calculation."
      />
      <ErrorText message={error || accounts.error || data.error} />
      <Card className="p-5">
        <p>
          Rate: {data.data?.quote.rate ?? "Loading…"} USD per EUR · Fee:{" "}
          {data.data ? Number(data.data.quote.fee_rate) * 100 + "%" : "…"}
        </p>
        <p>EUR available: {source ? money(source.available_balance) : "…"}</p>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <Field label="Amount in EUR">
            <input
              aria-label="Exchange amount"
              className={inputClass}
              value={amount}
              disabled={pending}
              onChange={(e) => {
                setAmount(e.target.value)
                reset()
              }}
              inputMode="decimal"
              required
            />
          </Field>
          <code className="block break-all text-xs">Key: {key.current}</code>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending || !source}>
              {pending
                ? "Exchanging…"
                : result
                  ? "Replay exchange"
                  : "Exchange"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={reset}
            >
              New exchange
            </Button>
          </div>
        </form>
      </Card>
      {result && (
        <Card className="p-4">
          <p role="status">
            Received {money(result.received, "USD")} · fee {money(result.fee)}{" "}
            {result.replayed ? "(replayed)" : ""}
          </p>
          <code className="text-xs break-all">{result.id}</code>
        </Card>
      )}
      <h2 className="font-semibold">Exchange history</h2>
      {data.data?.history.map((x) => (
        <Card key={x.id} className="p-4">
          {money(x.amount)} → {money(x.received, "USD")} · fee {money(x.fee)}
          <code className="block text-xs break-all">{x.id}</code>
        </Card>
      ))}
    </div>
  )
}

export function AgentQA() {
  const scenario = useRead<Scenario>("/api/scenarios")
  const [remoteUrl, setRemoteUrl] = useState("")
  const [accessNotice, setAccessNotice] = useState("")
  useEffect(() => {
    let active = true
    fetch("/.well-known/oauth-protected-resource/mcp", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((meta) => {
        if (active && meta?.resource === window.location.origin + "/mcp")
          setRemoteUrl(meta.resource)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  async function revokeAgents() {
    if (
      !window.confirm(
        "Revoke all remote agent access tokens for your own workspace?",
      )
    )
      return
    try {
      const result = await post<{ revoked: number }>("/api/qa", {
        action: "agent.revoke_all",
      })
      setAccessNotice("Remote access revoked: " + result.revoked + " tokens.")
    } catch (e) {
      setAccessNotice(errorMessage(e))
    }
  }
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false)
  async function setMode(mode: string) {
    setPending(true)
    setError("")
    try {
      await post("/api/scenarios", { mode })
      await scenario.reload()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Agent-ready QA"
        title="Automation & agents"
        description="Run repeatable HTTP and database checks with an agent in a local checkout. This page does not execute arbitrary code or contact a paid AI provider."
      />
      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5">
          <h2 className="font-semibold">Discover capabilities</h2>
          <code className="mt-3 block text-sm">
            pnpm --silent qa:agent list
          </code>
          <p className="mt-3 text-sm">
            Machine-readable catalog of supported suites and evidence.
          </p>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Run automated regression</h2>
          <code className="mt-3 block text-sm">
            pnpm --silent qa:agent run regression
          </code>
          <p className="mt-3 text-sm">
            Fresh disposable database, real HTTP requests, JSON result, nonzero
            exit on failure.
          </p>
        </Card>
      </div>
      <Card className="p-5">
        <h2 className="font-semibold">
          Controlled incident: lost payment response
        </h2>
        <p className="mt-2 text-sm">
          Arm once, make a payment, inspect its 503 and request ID, then retry
          the same key. Compare ledger, balance and audit log.
        </p>
        {scenario.data ? (
          <>
            <p className="my-3">Mode: {scenario.data.mode}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={pending}
                onClick={() => void setMode("PAYMENT_RESPONSE_LOST")}
              >
                Arm once
              </Button>
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => void setMode("NONE")}
              >
                Disarm
              </Button>
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">
            {scenario.loading
              ? "Checking availability…"
              : "Fault injection is available only in the local lab. It is disabled in hosted environments."}
          </p>
        )}
        <ErrorText message={error} />
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">Connect an AI agent (MCP)</h2>
        {remoteUrl ? (
          <div className="mt-3 space-y-2">
            <p className="text-sm">Verified remote resource metadata:</p>
            <code className="block break-all text-xs">{remoteUrl}</code>
            <Button
              variant="secondary"
              onClick={() =>
                void navigator.clipboard
                  .writeText(remoteUrl)
                  .then(() => setAccessNotice("MCP URL copied"))
                  .catch(() => setAccessNotice("Copy the URL manually"))
              }
            >
              Copy MCP URL
            </Button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Remote connection is not configured on this origin. Local MCP
            remains available.
          </p>
        )}
        <div className="mt-3">
          <Button variant="secondary" onClick={() => void revokeAgents()}>
            Revoke all my remote agent access
          </Button>
          {accessNotice && (
            <p role="status" className="mt-2 text-sm">
              {accessNotice}
            </p>
          )}
        </div>
        <p className="mt-2 text-sm">
          Start pnpm lab:workspace to retain your synthetic data. Add the stdio
          MCP server to a compatible AI client using node and the absolute path
          to scripts/qa-mcp.mjs. Sign in with the same fictional .test learner
          as the web UI.
        </p>
        <code className="mt-3 block text-sm">pnpm qa:mcp</code>
        <p className="mt-2 text-sm text-muted">
          Tools read the OpenAPI contract, create requirements and cases, run
          real tests, import the results and register defects. Remote MCP and
          autonomous model orchestration are not deployed yet.
        </p>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">Agent workflow</h2>
        <ol className="mt-3 list-decimal pl-5 space-y-2 text-sm">
          <li>Read the OpenAPI contract and requirements.</li>
          <li>Design cases with boundary, negative and ownership checks.</li>
          <li>
            Run deterministic regression and collect exact evidence. Use pnpm
            --silent qa:agent run browser after building and installing
            Chromium.
          </li>
          <li>
            Propose a bug report or test patch. Human review before merge or
            deployment.
          </li>
        </ol>
      </Card>
    </div>
  )
}
