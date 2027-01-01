import Ajv2020 from "ajv/dist/2020.js"
import addFormats from "ajv-formats"

type RecordValue = Record<string, unknown>
const record = (value: unknown): RecordValue | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as RecordValue
    : undefined

export type CapturedResponse = {
  method: string
  path: string
  status: number
  contentType: string | null
  requestId: string | null
  bodyText: string
}
export type ContractReport = {
  operation: string
  httpStatus: number
  contentType: string | null
  requestId: string | null
  contractVersion: string | null
  outcome: "PASSED" | "FAILED" | "PARTIAL" | "NOT_CHECKED"
  statusDocumented: boolean | null
  schemaChecked: boolean
  issues: {
    code: string
    path: string
    detail?: string
  }[]
}

function dereferenceSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dereferenceSchema)
  const item = record(value)
  if (!item) return value
  return Object.fromEntries(
    Object.entries(item).map(([key, child]) => {
      if (key !== "$ref") return [key, dereferenceSchema(child)]
      if (
        typeof child !== "string" ||
        !child.startsWith("#/components/schemas/")
      )
        throw Error("Unsupported schema reference")
      return [key, child.replace("#/components/schemas/", "#/$defs/")]
    }),
  )
}

/** Validate only captured HTTP evidence against the supplied OpenAPI 3.1 document.
 * No API requests, repairs, coercion, remote refs, or fabricated passing outcomes.
 */
export function validateApiContract(
  document: unknown,
  observed: CapturedResponse,
): ContractReport {
  const spec = record(document)
  const path = observed.path.split("?")[0]
  const report: ContractReport = {
    operation: observed.method.toUpperCase() + " " + path,
    httpStatus: observed.status,
    contentType: observed.contentType,
    requestId: observed.requestId,
    contractVersion:
      typeof record(spec?.info)?.version === "string"
        ? String(record(spec?.info)?.version)
        : null,
    outcome: "NOT_CHECKED",
    statusDocumented: null,
    schemaChecked: false,
    issues: [],
  }
  const issue = (code: string, path = "/", detail?: string) =>
    report.issues.push({ code, path, ...(detail ? { detail } : {}) })
  try {
    if (typeof spec?.openapi !== "string" || !spec.openapi.startsWith("3.1."))
      throw Error("Expected OpenAPI 3.1")
    const operation = record(
      record(record(spec.paths)?.[path])?.[observed.method.toLowerCase()],
    )
    const responses = record(operation?.responses)
    if (!responses) {
      issue("OPERATION_UNDOCUMENTED")
      return report
    }
    const status = String(observed.status)
    const raw = record(
      responses[status] ?? responses[status[0] + "XX"] ?? responses.default,
    )
    if (!raw) {
      report.statusDocumented = false
      report.outcome = "FAILED"
      issue("STATUS_UNDOCUMENTED", "/", status)
      return report
    }
    report.statusDocumented = true
    const components = record(spec.components)
    let response = raw
    if ("$ref" in raw) {
      if (
        typeof raw.$ref !== "string" ||
        !raw.$ref.startsWith("#/components/responses/")
      )
        throw Error("Unsupported response reference")
      const resolved = record(
        record(components?.responses)?.[
          raw.$ref.slice("#/components/responses/".length)
        ],
      )
      if (!resolved || "$ref" in resolved)
        throw Error("Unresolved response reference")
      response = resolved
    }
    const content = record(response.content)
    if (!content || !Object.keys(content).length) {
      report.outcome = "PARTIAL"
      issue("BODY_SCHEMA_UNDOCUMENTED")
      return report
    }
    const mediaType =
      observed.contentType?.split(";")[0].trim().toLowerCase() ?? ""
    const media = record(content[mediaType])
    if (!media) {
      report.outcome = "FAILED"
      issue("CONTENT_TYPE_MISMATCH", "/", Object.keys(content).join(", "))
      return report
    }
    if (!mediaType.endsWith("/json") && !mediaType.endsWith("+json")) {
      report.outcome = "PARTIAL"
      issue("BODY_SCHEMA_UNDOCUMENTED")
      return report
    }
    if (media.schema === undefined) {
      report.outcome = "PARTIAL"
      issue("BODY_SCHEMA_UNDOCUMENTED")
      return report
    }
    if (observed.bodyText.length > 2_000_000) {
      issue("RESPONSE_TOO_LARGE")
      return report
    }
    let data: unknown
    try {
      data = JSON.parse(observed.bodyText)
    } catch {
      report.outcome = "FAILED"
      issue("INVALID_JSON")
      return report
    }
    const schema = dereferenceSchema(media.schema)
    if (!record(schema)) throw Error("Expected object response schema")
    const defs = dereferenceSchema(record(components?.schemas) ?? {})
    const ajv = new Ajv2020({
      allErrors: true,
      strict: true,
      strictTypes: false,
      keywords: ["example"],
    })
    addFormats(ajv, ["uuid", "date-time", "email"])
    const validate = ajv.compile({ ...schema as RecordValue, $defs: defs })
    const valid = validate(data)
    report.schemaChecked = true
    report.outcome = valid ? "PASSED" : "FAILED"
    for (const err of (validate.errors ?? []).slice(0, 30))
      issue(
        "SCHEMA_MISMATCH",
        err.instancePath || "/",
        err.keyword + ": " + (err.message ?? "invalid"),
      )
    return report
  } catch {
    report.outcome = "NOT_CHECKED"
    issue("SCHEMA_UNAVAILABLE")
    return report
  }
}
