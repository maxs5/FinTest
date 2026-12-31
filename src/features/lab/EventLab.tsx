import { TraceLink } from "./TraceLink"
import { useTranslation } from "../../i18n/Language"
import { useRef, useState } from "react"
import { Button, Card, PageHeader, Badge } from "../../components/ui"
import { api } from "./client"
import { ErrorText, useRead } from "./BankingPages"

type Event = {
  id: string
  event_type: string
  operation_id: string
  source_request_id: string
  payload: Record<string, unknown>
  status: "WAITING" | "RETRY" | "DEAD" | "PROCESSED"
  attempts: number
  last_error: string | null
  notification_id: string | null
  created_at: string
}
type Attempt = {
  event_id: string
  action: string
  mode: string
  result_status: string
  result_attempts: number
  request_id: string
  created_at: string
}
type Notice = {
  id: string
  event_id: string
  title: string
  message: string
  created_at: string
}
type QueueData = {
  events: Event[]
  counts: {
    status: string
    count: number
  }[]
  attempts: Attempt[]
  notifications: Notice[]
}
type Outcome = {
  eventId: string
  status: string
  attempts: number
  replayed: boolean
}

export function EventLab() {
  const tr = useTranslation()

  const { data, error, loading, reload } = useRead<QueueData>("/api/events")
  const [pending, setPending] = useState(false),
    [failure, setFailure] = useState(""),
    [receipt, setReceipt] = useState<Outcome | null>(null)
  const [filter, setFilter] = useState("ALL")
  const inFlight = useRef(false),
    keys = useRef<Record<string, string>>({})
  async function act(
    eventId: string,
    action: "PROCESS" | "REQUEUE",
    mode: "SUCCESS" | "SIMULATE_FAILURE" | "NONE",
  ) {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setFailure("")
    setReceipt(null)
    const slot = [eventId, action, mode].join(":")
    keys.current[slot] ??= crypto.randomUUID()
    try {
      const result = await api<Outcome>("/api/events", {
        method: "POST",
        body: JSON.stringify({
          eventId,
          action,
          mode,
          idempotencyKey: keys.current[slot],
        }),
      })
      setReceipt(result)
      delete keys.current[slot]
      await reload()
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Event request failed")
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }
  const events = (data?.events ?? []).filter(
    (e) => filter === "ALL" || e.status === filter,
  )
  return (
    <div className="space-y-5">
      <PageHeader
        title={tr("Async events lab")}
        eyebrow={tr("Backend QA · transactional outbox")}
        description={tr(
          "Real PostgreSQL event records and a manual consumer. Practice publish, retry, dead-letter and redrive without running Kafka or using paid services. A successful bank operation is independent of notification processing.",
        )}
        actions={
          <Button
            variant="secondary"
            disabled={pending || loading}
            onClick={() => void reload()}
          >
            {tr("Refresh queue")}
          </Button>
        }
      />
      <ErrorText message={error || failure} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {["WAITING", "RETRY", "DEAD", "PROCESSED"].map((status) => (
          <Card key={status} className="p-4">
            <p className="text-xs font-bold text-muted">{status}</p>
            <p className="mt-2 text-2xl font-semibold">
              {data?.counts.find((c) => c.status === status)?.count ?? 0}
            </p>
          </Card>
        ))}
      </div>
      <Card className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{tr("Event queue · latest 100")}</h2>
          <select
            aria-label={tr("Event status")}
            className="rounded-xl border border-line p-2"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {["ALL", "WAITING", "RETRY", "DEAD", "PROCESSED"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {receipt && (
          <p role="status" className="text-sm text-success">
            {receipt.status} {tr("· attempts")} {receipt.attempts}
            {receipt.replayed ? tr(" · replay, no duplicate effect") : ""}
          </p>
        )}
        {!events.length && !loading && (
          <p className="text-sm text-muted">
            {tr(
              "No events yet. Make a synthetic transfer, payment or exchange first.",
            )}
          </p>
        )}
        {events.map((e) => (
          <div
            key={e.id}
            className="border border-line rounded-xl p-4 space-y-2"
          >
            <div className="flex justify-between gap-2">
              <strong>{e.event_type}</strong>
              <Badge
                tone={
                  e.status === "PROCESSED"
                    ? "success"
                    : e.status === "DEAD"
                      ? "danger"
                      : e.status === "RETRY"
                        ? "warning"
                        : "neutral"
                }
              >
                {e.status} · {e.attempts}/3
              </Badge>
            </div>
            <p className="text-xs text-muted break-all">
              {tr("Event ID:")} {e.id}
            </p>
            <p className="text-xs text-muted break-all">
              {tr("Correlation / source request ID:")} {e.source_request_id}
            </p>
            <TraceLink requestId={e.source_request_id} />
            <pre className="text-xs whitespace-pre-wrap break-words">
              {JSON.stringify(e.payload, null, 2)}
            </pre>
            {e.last_error && (
              <p className="text-sm text-danger">{e.last_error}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {(e.status === "WAITING" || e.status === "RETRY") && (
                <>
                  <Button
                    disabled={pending}
                    onClick={() => void act(e.id, "PROCESS", "SUCCESS")}
                  >
                    {tr("Process event")}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={pending}
                    onClick={() =>
                      void act(e.id, "PROCESS", "SIMULATE_FAILURE")
                    }
                  >
                    {tr("Simulate failure")}
                  </Button>
                </>
              )}
              {e.status === "DEAD" && (
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() => void act(e.id, "REQUEUE", "NONE")}
                >
                  {tr("Redrive dead letter")}
                </Button>
              )}
              {e.status === "PROCESSED" && (
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() => void act(e.id, "PROCESS", "SUCCESS")}
                >
                  {tr("Replay delivery")}
                </Button>
              )}
            </div>
          </div>
        ))}
      </Card>
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">
          {tr("Consumer attempts · latest 100")}
        </h2>
        {data?.attempts.map((a) => (
          <div className="border-b border-line pb-2 text-sm" key={a.request_id}>
            <p>
              <Badge>{a.result_status}</Badge> {a.action} / {a.mode} ·{" "}
              {a.result_attempts} {tr("attempts")}
            </p>
            <code className="text-xs break-all">
              {tr("Request ID:")} {a.request_id} {tr("· event:")} {a.event_id}
            </code>
          </div>
        ))}
      </Card>
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">{tr("Delivered notifications")}</h2>
        {data?.notifications.map((n) => (
          <div className="border-b border-line pb-2" key={n.id}>
            <strong>{n.title}</strong>
            <p className="text-sm break-words">{n.message}</p>
            <code className="text-xs break-all">
              {tr("Event ID:")} {n.event_id}
            </code>
          </div>
        ))}
        {!data?.notifications.length && (
          <p className="text-sm text-muted">
            {tr("No notifications delivered.")}
          </p>
        )}
      </Card>
    </div>
  )
}
