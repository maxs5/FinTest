import { useState } from "react"
import { z } from "zod"
import { Badge, Card, Field, inputClass } from "../../components/ui"
import { useTranslation } from "../../i18n/Language"

const reportSchema = z.object({
  suite: z.literal("correlation"),
  environment: z.literal("local-disposable-pglite"),
  status: z.enum(["passed", "failed"]),
  correlationEvidence: z.object({
    correlation: z
      .object({
        sourceRequestId: z.uuid(),
        workerRequestId: z.uuid(),
        brokerRunId: z.uuid(),
        index: z.string().regex(/^fintest-qa-logs-[0-9a-f-]{36}$/),
        documentCount: z.number().int().min(1).max(100),
        dataView: z.object({
          title: z.string(),
          discoverUrl: z
            .string()
            .regex(/^http:\/\/127\.0\.0\.1:\d{1,5}\/app\/discover$/),
        }),
        sample: z
          .array(
            z.object({
              sourceRequestId: z.uuid(),
              requestId: z.uuid().optional(),
              component: z.enum(["http", "audit", "consumer", "kafka"]),
              action: z.string().max(80),
              topic: z.string().max(100).optional(),
              partition: z.number().int().min(0).optional(),
              offset: z
                .string()
                .regex(/^\d{1,30}$/)
                .optional(),
              committedOffset: z
                .string()
                .regex(/^\d{1,30}$/)
                .optional(),
              resultStatus: z.string().max(80).optional(),
              phase: z.enum(["initial", "redrive"]).optional(),
            }),
          )
          .min(1)
          .max(100),
      })
      .refine(
        (c) =>
          c.dataView.title === c.index &&
          c.sample.every((r) => r.sourceRequestId === c.sourceRequestId) &&
          ["http", "audit", "consumer", "kafka"].every((component) =>
            c.sample.some((r) => r.component === component),
          ) &&
          c.sample.some(
            (r) => r.component === "kafka" && r.requestId === c.workerRequestId,
          ),
      ),
  }),
})
export function CorrelationLab() {
  const tr = useTranslation()
  const [report, setReport] = useState<z.infer<typeof reportSchema> | null>(
    null,
  )
  const [invalid, setInvalid] = useState(false)
  async function load(file: File | undefined) {
    setReport(null)
    setInvalid(false)
    if (!file) return
    try {
      if (!file.size || file.size > 63000) throw Error("Invalid report")
      setReport(reportSchema.parse(JSON.parse(await file.text())))
    } catch {
      setInvalid(true)
    }
  }
  const c = report?.correlationEvidence.correlation
  return (
    <Card className="p-5 space-y-3" id="correlation-lab">
      <h2 className="font-semibold">
        {tr("HTTP → Kafka → Kibana correlation")}
      </h2>
      <p className="text-sm">
        {tr(
          "Follow the same synthetic operation through real broker records, HTTP responses and indexed logs. The three services run locally, never on the hosted bank.",
        )}
      </p>
      <div className="rounded bg-canvas p-3 text-xs break-all">
        <code>
          pnpm --silent qa:agent run correlation &gt; qa-correlation-report.json
        </code>
      </div>
      <a
        className="text-sm underline"
        href="https://github.com/maxs5/FinTest/blob/feat/fin-test-kafka-kibana-correlation/docs/kafka-kibana-correlation.md"
        target="_blank"
        rel="noreferrer"
      >
        {tr("Correlation lab setup and evidence")}
      </a>
      <Field label={tr("Load local correlation JSON report")}>
        <input
          className={inputClass}
          type="file"
          accept=".json,application/json"
          aria-label={tr("Load local correlation JSON report")}
          onChange={(e) => void load(e.target.files?.[0])}
        />
      </Field>
      {invalid && (
        <p role="alert" className="text-danger text-sm">
          {tr("Invalid or incomplete correlation report.")}
        </p>
      )}
      {c && report && (
        <div className="space-y-3" aria-live="polite">
          <Badge tone="neutral">
            {tr("Supplied report · not independently verified")}
          </Badge>
          <p className="text-sm">
            {report.status.toUpperCase()} · {c.documentCount}{" "}
            {tr("Indexed documents")}
          </p>
          <p className="text-xs break-all">
            Source Request ID: <code>{c.sourceRequestId}</code>
          </p>
          <p className="text-xs break-all">
            Worker Request ID: <code>{c.workerRequestId}</code>
          </p>
          <p className="text-xs break-all">
            Kibana Data View: <code>{c.index}</code>
          </p>
          <div className="rounded bg-canvas p-3 text-xs break-all">
            <p>KQL</p>
            <code>sourceRequestId : "{c.sourceRequestId}"</code>
            <p className="mt-2">
              <code>requestId : "{c.workerRequestId}"</code>
            </p>
          </div>
          <p className="text-xs text-muted">
            {tr(
              "Open the Data View in your running local Kibana before stopping the stack. IDs cannot be searched in the hosted bank.",
            )}
          </p>
          <div className="max-h-80 space-y-2 overflow-auto">
            {c.sample.map((r, i) => (
              <div className="rounded border p-2 text-xs break-all" key={i}>
                <strong>
                  {r.component} · {r.action}
                </strong>
                {r.resultStatus ? " · " + r.resultStatus : ""}
                {r.topic && (
                  <p>
                    {r.topic} · partition {r.partition} · offset {r.offset}
                    {r.committedOffset !== undefined
                      ? " → " + r.committedOffset
                      : ""}
                  </p>
                )}
                {r.requestId && (
                  <p className="text-muted">Request ID: {r.requestId}</p>
                )}
              </div>
            ))}
          </div>
          <a className="text-sm underline" href="#/test-runs">
            {tr("Import report into QA workspace")}
          </a>
        </div>
      )}
    </Card>
  )
}
