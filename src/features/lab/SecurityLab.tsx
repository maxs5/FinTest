import { useState } from "react"
import { z } from "zod"
import { Badge, Card, Field, inputClass } from "../../components/ui"
import { useTranslation } from "../../i18n/Language"

const observation = z.object({
  method: z.enum(["GET", "POST", "DELETE"]),
  path: z.enum([
    "/api/auth",
    "/api/accounts",
    "/api/transfers",
    "/api/qa",
    "/api/team",
    "/api/mentor",
  ]),
  expected: z.number().int().min(100).max(599),
  actual: z.number().int().min(100).max(599),
  requestId: z.uuid().nullable(),
})
const evidence = z.object({
  requests: z.array(observation).max(10),
  assertion: z.enum(["Passed", "Failed"]),
})
const reportSchema = z
  .object({
    suite: z.literal("security"),
    environment: z.literal("local-disposable-pglite"),
    status: z.enum(["passed", "failed"]),
    checks: z
      .array(
        z.object({
          name: z
            .string()
            .regex(/^SEC-0[1-8]: /)
            .max(160),
          status: z.enum(["passed", "failed"]),
          evidence: z
            .string()
            .max(2000)
            .transform((value, ctx) => {
              try {
                return evidence.parse(JSON.parse(value))
              } catch {
                ctx.addIssue({ code: "custom", message: "Invalid evidence" })
                return z.NEVER
              }
            }),
        }),
      )
      .min(1)
      .max(8),
  })
  .refine((report) => {
    const ids = new Set(report.checks.map((c) => c.name.slice(0, 6)))
    return (
      ids.size === report.checks.length &&
      (report.status !== "passed" ||
        (ids.size === 8 &&
          report.checks.every((c) => c.status === "passed"))) &&
      report.checks.every(
        (c) =>
          c.status === "failed" ||
          (c.evidence.assertion === "Passed" &&
            c.evidence.requests.length > 0 &&
            c.evidence.requests.every(
              (r) => r.expected === r.actual && r.requestId,
            )),
      )
    )
  })

export function SecurityLab() {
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
  return (
    <Card className="p-5 space-y-3" id="security-lab">
      <h2 className="font-semibold">{tr("Security QA lab")}</h2>
      <p className="text-sm">
        {tr(
          "Practice access control using disposable synthetic learners. The hosted site is a report viewer, not a security scanner.",
        )}
      </p>
      <ul className="text-sm list-disc pl-5 space-y-1">
        <li>
          {tr(
            "Authentication: compare anonymous, valid, expired and signed-out sessions.",
          )}
        </li>
        <li>
          {tr(
            "Authorization: compare own resources, another synthetic learner and mentor assignments.",
          )}
        </li>
        <li>
          {tr(
            "Evidence: compare HTTP status, Request ID and unchanged bank or QA state.",
          )}
        </li>
      </ul>
      <div className="rounded bg-canvas p-3 text-xs break-all">
        <code>
          pnpm --silent qa:agent run security &gt; qa-security-report.json
        </code>
      </div>
      <a
        className="text-sm underline"
        href="https://github.com/maxs5/FinTest/blob/feat/fin-test-security-lab/docs/security-lab.md"
        target="_blank"
        rel="noreferrer"
      >
        {tr("Security lab setup and manual exercises")}
      </a>
      <Field label={tr("Load local security JSON report")}>
        <input
          type="file"
          aria-label={tr("Load local security JSON report")}
          accept=".json,application/json"
          className={inputClass}
          onChange={(e) => void load(e.target.files?.[0])}
        />
      </Field>
      {invalid && (
        <p role="alert" className="text-danger text-sm">
          {tr("Invalid or incomplete security report.")}
        </p>
      )}
      {report && (
        <div className="space-y-3" aria-live="polite">
          <Badge tone="neutral">
            {tr("Supplied report · not independently verified")}
          </Badge>
          <p className="text-sm">
            {report.status.toUpperCase()} ·{" "}
            {report.checks.filter((c) => c.status === "passed").length}/
            {report.checks.length}
          </p>
          {report.checks.map((check) => (
            <details key={check.name} className="rounded border p-3">
              <summary className="cursor-pointer text-sm break-words">
                {check.name} · {check.status.toUpperCase()}
              </summary>
              <div className="space-y-2 mt-2">
                {check.evidence.requests.map((r, index) => (
                  <div key={index} className="text-xs break-all">
                    <code>
                      {r.method} {r.path}
                    </code>{" "}
                    · {tr("Expected")}: {r.expected} · {tr("Actual")}:{" "}
                    {r.actual}
                    <p className="text-muted">
                      Request ID: {r.requestId ?? "—"}
                    </p>
                  </div>
                ))}
              </div>
            </details>
          ))}
          <a className="text-sm underline" href="#/test-runs">
            {tr("Import report into QA workspace")}
          </a>
        </div>
      )}
      <p className="text-xs text-muted">
        {tr(
          "These Request IDs belong only to the disposable local run, not the hosted trace explorer. No credentials or hidden candidate answers are included.",
        )}
      </p>
    </Card>
  )
}
