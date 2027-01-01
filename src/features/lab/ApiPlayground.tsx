import { TraceLink } from "./TraceLink"
import { useTranslation } from "../../i18n/Language"
import { useState } from "react"
import type { ContractReport } from "../../../shared/api-contract"
import { ContractResult } from "./ContractResult"
import { Button, Card, inputClass, PageHeader } from "../../components/ui"
export function LiveApiPlayground() {
  const tr = useTranslation()

  const [method, setMethod] = useState("GET")
  const [path, setPath] = useState("/api/accounts")
  const [body, setBody] = useState("{}")
  const [result, setResult] = useState("")
  const [status, setStatus] = useState("")
  const [requestId, setRequestId] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [contract, setContract] = useState<ContractReport | null>(null)
  const [contractUnavailable, setContractUnavailable] = useState(false)
  async function send() {
    setPending(true)
    setResult("")
    setStatus("")
    setRequestId(null)
    setContract(null)
    setContractUnavailable(false)
    try {
      const url = new URL(path, window.location.origin)
      // The lab is a real HTTP client, but never an arbitrary cross-site proxy.
      if (
        url.origin !== window.location.origin ||
        ![
          "/api/auth",
          "/api/accounts",
          "/api/transactions",
          "/api/transfers",
          "/api/cards",
          "/api/payments",
          "/api/exchange",
          "/api/scenarios",
          "/api/qa",
          "/api/reset",
          "/api/events",
          "/api/practice",
          "/api/sql-snapshot",
          "/api/trace",
          "/api/logs",
          "/api/health",
          "/api/db-health",
        ].includes(url.pathname) ||
        (url.pathname === "/api/auth" && method !== "GET")
      )
        throw new Error("Select a supported same-origin training API")
      const started = performance.now()
      const response = await fetch(url, {
        method,
        credentials: "same-origin",
        ...(method === "POST"
          ? { body, headers: { "Content-Type": "application/json" } }
          : {}),
      })
      const content = await response.text()
      setRequestId(response.headers.get("X-Request-ID"))
      const elapsed = Math.round(performance.now() - started)
      setStatus(
        `${response.status} ${response.statusText} · ${elapsed} ms · request ID: ${response.headers.get("X-Request-ID") ?? "not supplied"}`,
      )
      try {
        setResult(JSON.stringify(JSON.parse(content), null, 2))
      } catch {
        setResult(content)
      }
      try {
        const [validator, specification] = await Promise.all([
          import("../../../shared/api-contract"),
          fetch("/openapi.json", { cache: "no-cache" }),
        ])
        if (!specification.ok) throw new Error("OpenAPI unavailable")
        setContract(
          validator.validateApiContract(await specification.json(), {
            method,
            path: url.pathname,
            status: response.status,
            contentType: response.headers.get("Content-Type"),
            requestId: response.headers.get("X-Request-ID"),
            bodyText: content,
          }),
        )
      } catch {
        setContractUnavailable(true)
      }
    } catch (e) {
      setStatus("Request failed")
      setResult(e instanceof Error ? e.message : "Unknown error")
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tr("Developer tools")}
        title={tr("API playground")}
        description={tr(
          "Send real HTTP requests to the training API, inspect status, timing, body and request ID.",
        )}
        actions={
          <a
            className="text-sm font-bold text-accent-strong"
            href="/openapi.json"
            target="_blank"
            rel="noreferrer"
          >
            {tr("OpenAPI specification ↗")}
          </a>
        }
      />
      <Card className="p-5">
        <div className="flex gap-2">
          <select
            aria-label={tr("Method")}
            className={inputClass + " w-28"}
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option>GET</option>
            <option>POST</option>
          </select>
          <input
            aria-label={tr("Endpoint")}
            className={inputClass}
            value={path}
            onChange={(e) => setPath(e.target.value)}
          />
        </div>
        {method === "POST" && (
          <textarea
            aria-label={tr("JSON body")}
            className={inputClass + " mt-4 min-h-40 font-mono"}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        )}
        <Button onClick={() => void send()} disabled={pending} className="mt-4">
          {pending ? tr("Sending…") : tr("Send request")}
        </Button>
      </Card>
      <Card className="p-5">
        <p role="status" className="font-semibold">
          {tr(status || "Ready")}
        </p>
        <TraceLink requestId={requestId} />
        <pre className="mt-4 overflow-x-auto whitespace-pre-wrap break-words text-xs">
          {result || tr("Response will appear here.")}
        </pre>
      </Card>
      <ContractResult report={contract} unavailable={contractUnavailable} />
    </div>
  )
}
