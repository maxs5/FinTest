import { ConsistencyChecks } from "./ConsistencyChecks"
import { useTranslation } from "../../i18n/Language"
import { lazy, useEffect, useRef, useState, type FormEvent } from "react"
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

const PerformanceLab = lazy(async () => ({
  default: (await import("./PerformanceLab")).PerformanceLab,
}))

const SecurityLab = lazy(async () => ({
  default: (await import("./SecurityLab")).SecurityLab,
}))

const CorrelationLab = lazy(async () => ({
  default: (await import("./CorrelationLab")).CorrelationLab,
}))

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
  const tr = useTranslation()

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
        eyebrow={tr("Live training bank")}
        title={tr("Virtual cards")}
        description={tr(
          "Issue a synthetic card, change its daily spending limit, freeze and unfreeze it. No real payment network.",
        )}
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
          <Field label={tr("Account")}>
            <select
              aria-label={tr("Card account")}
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
          <Field label={tr("Daily spending limit")}>
            <input
              aria-label={tr("Daily spending limit")}
              className={inputClass}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              inputMode="decimal"
              required
            />
          </Field>
          <Button type="submit" disabled={pending || !choice}>
            {tr("Create virtual card")}
          </Button>
        </form>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {cards.data?.map((c) => (
          <Card key={c.id} className="p-5">
            <div className="flex justify-between">
              <h2 className="font-semibold">
                {tr("Virtual ••••")} {c.last4}
              </h2>
              <Badge tone={c.status === "ACTIVE" ? "success" : "warning"}>
                {c.status}
              </Badge>
            </div>
            <p className="mt-3 text-sm">
              {tr("Spent today (UTC):")} {money(c.daily_spent, c.currency)}
            </p>
            <p className="text-sm">
              {tr("Daily limit:")} {money(c.spending_limit, c.currency)}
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
                {c.status === "ACTIVE" ? tr("Freeze") : tr("Unfreeze")}
              </Button>
              <Button
                variant="secondary"
                disabled={pending || c.status === "CLOSED"}
                onClick={() =>
                  void action({ action: "limit", cardId: c.id, limit })
                }
              >
                {tr("Set limit to")} {limit || "…"}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {cards.data?.length === 0 && (
        <p>{tr("No cards yet. Create your first virtual card.")}</p>
      )}
    </div>
  )
}

export function LivePayments() {
  const tr = useTranslation()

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
        eyebrow={tr("Live training bank")}
        title={tr("Payments")}
        description={tr(
          "Test daily limits, frozen cards, balances and repeated submissions with the same idempotency key.",
        )}
      />
      <ErrorText message={error || cards.error || history.error} />
      <Card className="p-5">
        <form onSubmit={submit} className="space-y-4">
          <Field label={tr("Card")}>
            <select
              aria-label={tr("Payment card")}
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
          <Field label={tr("Merchant")}>
            <input
              aria-label={tr("Merchant")}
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
          <Field label={tr("Amount")}>
            <input
              aria-label={tr("Payment amount")}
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
          <code className="block break-all text-xs">
            {tr("Key:")} {key.current}
          </code>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending || !selected}>
              {pending
                ? tr("Sending…")
                : result || error
                  ? tr("Retry same payment")
                  : tr("Make payment")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={reset}
            >
              {tr("New payment")}
            </Button>
          </div>
          {!selected && <p>{tr("Create a card first in Cards.")}</p>}
        </form>
      </Card>
      {result && (
        <Card className="p-4">
          <p role="status">
            {result.status} · {money(result.amount, result.currency)}{" "}
            {result.replayed ? tr("(replay: no second debit)") : ""}
          </p>
          <code className="text-xs break-all">{result.id}</code>
        </Card>
      )}
      <h2 className="font-semibold">
        {tr("Payment history (actual records)")}
      </h2>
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
  const tr = useTranslation()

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
        eyebrow={tr("Live training bank")}
        title={tr("Exchange EUR → USD")}
        description={tr(
          "Deterministic training rate, 1% fee rounded in EUR, then USD credited to your own account. Actual backend calculation.",
        )}
      />
      <ErrorText message={error || accounts.error || data.error} />
      <Card className="p-5">
        <p>
          {tr("Rate:")} {data.data?.quote.rate ?? "Loading…"}{" "}
          {tr("USD per EUR · Fee:")}{" "}
          {data.data ? Number(data.data.quote.fee_rate) * 100 + "%" : "…"}
        </p>
        <p>
          {tr("EUR available:")}{" "}
          {source ? money(source.available_balance) : "…"}
        </p>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <Field label={tr("Amount in EUR")}>
            <input
              aria-label={tr("Exchange amount")}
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
          <code className="block break-all text-xs">
            {tr("Key:")} {key.current}
          </code>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending || !source}>
              {pending
                ? tr("Exchanging…")
                : result
                  ? tr("Replay exchange")
                  : tr("Exchange")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={reset}
            >
              {tr("New exchange")}
            </Button>
          </div>
        </form>
      </Card>
      {result && (
        <Card className="p-4">
          <p role="status">
            {tr("Received")} {money(result.received, "USD")} {tr("· fee")}{" "}
            {money(result.fee)} {result.replayed ? tr("(replayed)") : ""}
          </p>
          <code className="text-xs break-all">{result.id}</code>
        </Card>
      )}
      <h2 className="font-semibold">{tr("Exchange history")}</h2>
      {data.data?.history.map((x) => (
        <Card key={x.id} className="p-4">
          {money(x.amount)} → {money(x.received, "USD")} {tr("· fee")}{" "}
          {money(x.fee)}
          <code className="block text-xs break-all">{x.id}</code>
        </Card>
      ))}
    </div>
  )
}

export function AgentQA() {
  const tr = useTranslation()

  const scenario = useRead<Scenario>("/api/scenarios")
  const [remoteUrl, setRemoteUrl] = useState("")
  const [remoteChecking, setRemoteChecking] = useState(true)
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
      .finally(() => {
        if (active) setRemoteChecking(false)
      })
    return () => {
      active = false
    }
  }, [])
  async function revokeAgents() {
    if (
      !window.confirm(
        tr("Revoke all remote agent access tokens for your own workspace?"),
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
        eyebrow={tr("Agent-ready QA")}
        title={tr("Automation & agents")}
        description={tr(
          "Run repeatable HTTP and database checks with an agent in a local checkout. This page does not execute arbitrary code or contact a paid AI provider.",
        )}
      />
      <ConsistencyChecks />
      <PerformanceLab />
      <SecurityLab />
      <CorrelationLab />
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">
          {tr("Agent custom automation workflow")}
        </h2>
        <p className="text-sm">
          {tr(
            "An authorized agent can read public requirements, create a bounded plan, execute steps, inspect actual assertions, and attach completed evidence to a test case. No model API is needed for the tools themselves.",
          )}
        </p>
        <ol className="list-decimal pl-5 text-sm space-y-1">
          <li>
            <code>qa_candidate_requirements</code>
          </li>
          <li>
            <code>qa_automation_start</code> → <code>qa_automation_step</code>
          </li>
          <li>
            <code>qa_automation_read</code> → <code>qa_automation_import</code>
          </li>
          <li>
            <code>qa_create_bug</code> / <code>qa_release_readiness</code>
          </li>
        </ol>
        <p className="text-xs text-muted">
          {tr(
            "Remote MCP returns candidate-equivalent statuses, not separate network HTTP responses. UI checks require local Playwright. The personal AI client is not connected automatically.",
          )}
        </p>
        <a
          className="text-sm underline text-accent-strong"
          href="#/custom-automation"
        >
          {tr("Custom automation")}
        </a>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5">
          <h2 className="font-semibold">{tr("Discover capabilities")}</h2>
          <code className="mt-3 block text-sm">
            pnpm --silent qa:agent list
          </code>
          <p className="mt-3 text-sm">
            {tr("Machine-readable catalog of supported suites and evidence.")}
          </p>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">{tr("Run automated regression")}</h2>
          <code className="mt-3 block text-sm">
            pnpm --silent qa:agent run regression
          </code>
          <p className="mt-3 text-sm">
            {tr(
              "Fresh disposable database, real HTTP requests, JSON result, nonzero exit on failure.",
            )}
          </p>
        </Card>
      </div>
      <Card className="p-5">
        <h2 className="font-semibold">{tr("Apache Kafka: local practice")}</h2>
        <p className="mt-2 text-sm">
          {tr(
            "Use a real local Kafka broker to test event delivery, duplicate processing, retries, dead-letter topics, redrive and committed offsets. The cloud bank still uses PostgreSQL outbox.",
          )}
        </p>
        <code className="mt-3 block text-sm">
          pnpm --silent qa:agent run kafka
        </code>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "Requires a local Apache Kafka broker. The report contains actual topic and partition offsets and request IDs. No broker is started by the website.",
          )}
        </p>
        <a
          className="mt-2 block text-sm underline"
          href="https://github.com/maxs5/FinTest/blob/feat/fin-test-kafka-lab/docs/kafka-lab.md"
          target="_blank"
          rel="noreferrer"
        >
          {tr("Kafka lab setup and exercises")}
        </a>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">
          {tr("Elasticsearch & Kibana: local log practice")}
        </h2>
        <p className="mt-2 text-sm">
          {tr(
            "Investigate a real synthetic HTTP 503, distinguish it from a committed payment, find the retry and trace the consumer by Request ID in Kibana Discover.",
          )}
        </p>
        <code className="mt-3 block text-sm">
          pnpm --silent qa:agent run logs
        </code>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "Requires a dedicated local Elastic Basic stack. Only synthetic allowlisted logs are indexed; the cloud website does not run Kibana.",
          )}
        </p>
        <a
          className="mt-2 block text-sm underline"
          href="https://github.com/maxs5/FinTest/blob/feat/fin-test-kibana-lab/docs/logs-lab.md"
          target="_blank"
          rel="noreferrer"
        >
          {tr("Kibana setup and log exercises")}
        </a>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">
          {tr("Controlled incident: lost payment response")}
        </h2>
        <p className="mt-2 text-sm">
          {tr(
            "Arm once, make a payment, inspect its 503 and request ID, then retry the same key. Compare ledger, balance and audit log.",
          )}
        </p>
        {scenario.data ? (
          <>
            <p className="my-3">
              {tr("Mode:")} {scenario.data.mode}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={pending}
                onClick={() => void setMode("PAYMENT_RESPONSE_LOST")}
              >
                {tr("Arm once")}
              </Button>
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => void setMode("NONE")}
              >
                {tr("Disarm")}
              </Button>
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">
            {scenario.loading
              ? tr("Checking availability…")
              : tr(
                  "Fault injection is available only in the local lab. It is disabled in hosted environments.",
                )}
          </p>
        )}
        <ErrorText message={error} />
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">{tr("Connect an AI agent (MCP)")}</h2>
        {remoteChecking ? (
          <p role="status" className="mt-3 text-sm text-muted">
            {tr("Checking availability…")}
          </p>
        ) : remoteUrl ? (
          <div className="mt-3 space-y-2">
            <p className="text-sm">
              {tr("Verified remote resource metadata:")}
            </p>
            <code className="block break-all text-xs">{remoteUrl}</code>
            <p className="text-sm">
              {tr(
                "This endpoint is available for connection, not yet connected to your AI client. Use OAuth, log in with your practice account and approve only the scopes you need.",
              )}
            </p>
            <p className="text-sm">
              {tr(
                "For ChatGPT, add a custom MCP server in Plugins if your account supports it. Confirm the exact callback with the administrator.",
              )}
            </p>
            <a
              className="block text-sm underline"
              href="https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt"
              target="_blank"
              rel="noreferrer"
            >
              {tr("Official ChatGPT connection guide")}
            </a>
            <Button
              variant="secondary"
              onClick={() =>
                void navigator.clipboard
                  .writeText(remoteUrl)
                  .then(() => setAccessNotice(tr("MCP URL copied")))
                  .catch(() => setAccessNotice(tr("Copy the URL manually")))
              }
            >
              {tr("Copy MCP URL")}
            </Button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">
            {tr(
              "Remote connection is not configured on this origin. Local MCP remains available.",
            )}
          </p>
        )}
        <div className="mt-3">
          <Button variant="secondary" onClick={() => void revokeAgents()}>
            {tr("Revoke all my remote agent access")}
          </Button>
          {accessNotice && (
            <p role="status" className="mt-2 text-sm">
              {accessNotice}
            </p>
          )}
        </div>
        <p className="mt-2 text-sm">
          {tr(
            "Start pnpm lab:workspace to retain your synthetic data. Add the stdio MCP server to a compatible AI client using node and the absolute path to scripts/qa-mcp.mjs. Sign in with the same fictional .test learner as the web UI.",
          )}
        </p>
        <code className="mt-3 block text-sm">pnpm qa:mcp</code>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "Local MCP runs disposable automated suites. Remote MCP supports scoped consistency checks, trace evidence and isolated practice tasks; full regression runs locally or in CI. No model API is called by FinTest.",
          )}
        </p>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">{tr("External agent acceptance")}</h2>
        <p className="mt-2 text-sm">
          {tr(
            "Practice a complete QA cycle: consent, test design, actual regression, linked evidence, candidate defect and access revocation.",
          )}
        </p>
        <code className="mt-3 block text-sm">pnpm --silent qa:acceptance</code>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "Runs on a disposable local database with the official MCP SDK; no AI model or paid API is invoked. A passing control test does not fix the deliberately broken candidate.",
          )}
        </p>
        <a
          className="mt-2 block text-sm underline"
          href="https://github.com/maxs5/FinTest/blob/feat/fin-test-agent-acceptance/docs/agent-acceptance.md"
          target="_blank"
          rel="noreferrer"
        >
          {tr("External agent exercise and connection guide")}
        </a>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">{tr("Agent workflow")}</h2>
        <ol className="mt-3 list-decimal pl-5 space-y-2 text-sm">
          <li>{tr("Read the OpenAPI contract and requirements.")}</li>
          <li>
            {tr("Design cases with boundary, negative and ownership checks.")}
          </li>
          <li>
            {tr(
              "Run deterministic regression and collect exact evidence. Use pnpm --silent qa:agent run browser after building and installing Chromium.",
            )}
          </li>
          <li>
            {tr(
              "Propose a bug report or test patch. Human review before merge or deployment.",
            )}
          </li>
        </ol>
      </Card>
    </div>
  )
}
