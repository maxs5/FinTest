import type { ContractReport } from "../../../shared/api-contract"
import { Badge, Button, Card } from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import { downloadJson } from "./download-json"
export function ContractResult({
  report,
  unavailable,
}: {
  report: ContractReport | null
  unavailable: boolean
}) {
  const tr = useTranslation()
  const statuses = {
    PASSED: tr("Contract passed"),
    FAILED: tr("Contract failed"),
    PARTIAL: tr("Contract partly checked"),
    NOT_CHECKED: tr("Contract not checked"),
  }
  const issues: Record<string, string> = {
    OPERATION_UNDOCUMENTED: tr("Operation is not documented."),
    STATUS_UNDOCUMENTED: tr("HTTP status is not documented."),
    BODY_SCHEMA_UNDOCUMENTED: tr(
      "Response body schema is not documented; status alone is not a pass.",
    ),
    CONTENT_TYPE_MISMATCH: tr(
      "Response content type differs from the contract.",
    ),
    RESPONSE_TOO_LARGE: tr("Response exceeds the local validation limit."),
    INVALID_JSON: tr("Response is not valid JSON."),
    SCHEMA_MISMATCH: tr("Body does not match the JSON Schema."),
    SCHEMA_UNAVAILABLE: tr("Contract schema could not be compiled or loaded."),
  }
  if (!report && !unavailable) return null
  return (
    <Card className="p-5 space-y-3" id="contract-result">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{tr("OpenAPI contract check")}</h2>
        <Badge
          tone={
            report?.outcome === "PASSED"
              ? "success"
              : report?.outcome === "FAILED"
                ? "danger"
                : "warning"
          }
        >
          {report ? statuses[report.outcome] : statuses.NOT_CHECKED}
        </Badge>
      </div>
      <p className="text-xs text-muted">
        {tr(
          "A documented error response can pass its contract. This is not a business-logic or release verdict.",
        )}
      </p>
      {unavailable && (
        <p className="text-sm text-danger">
          {tr("Contract schema could not be compiled or loaded.")}
        </p>
      )}
      {report && (
        <>
          <p className="text-sm">
            {report.operation} · HTTP {report.httpStatus} · OpenAPI{" "}
            {report.contractVersion ?? "—"}
          </p>
          {report.issues.map((issue, i) => (
            <div key={i} className="border-t pt-2 text-sm">
              <p>{issues[issue.code] ?? issue.code}</p>
              <code className="break-all text-xs">
                {issue.path}
                {issue.detail ? " · " + issue.detail : ""}
              </code>
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => downloadJson(report, "contract-check.json")}
          >
            {tr("Download contract report")}
          </Button>
        </>
      )}
    </Card>
  )
}
