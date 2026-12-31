import {
  candidateRevisions,
  type CandidateRevision,
} from "./candidate-revisions.ts"

export type Scalar = string | number | boolean | null
export type Operator = "eq" | "neq" | "exists" | "missing" | "gte" | "lte" | "contains"
export type Assertion = {
  path: string
  operator: Operator
  expected: Scalar
}
export type PlanStep = {
  input: Record<string, Scalar>
  assertions: Assertion[]
}
export type AutomationPlan = {
  schemaVersion: 1
  name: string
  revision: CandidateRevision
  steps: PlanStep[]
}
export type Observation = {
  status: number
  data: unknown
  ui?: Record<string, string>
}
export type AssertionResult = Assertion & {
  outcome: "PASSED" | "FAILED" | "SKIPPED"
  actual: unknown
  present: boolean
}
export const operators = [
  "eq",
  "neq",
  "exists",
  "missing",
  "gte",
  "lte",
  "contains",
] as const
export const uiPaths = ["ui.eur", "ui.recipient", "ui.usd", "ui.card"] as const
export class PlanError extends Error {
  constructor() {
    super("INVALID_AUTOMATION_PLAN")
  }
}
const bad = (): never => {
  throw new PlanError()
}
const plain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v)
const scalar = (v: unknown): v is Scalar =>
  v === null ||
  typeof v === "boolean" ||
  (typeof v === "number" && Number.isFinite(v)) ||
  (typeof v === "string" && v.length <= 160)
const keys = (v: Record<string, unknown>, allowed: string[]) => {
  if (Object.keys(v).some((k) => !allowed.includes(k))) bad()
}
const safeSegment = (s: string) =>
  /^[A-Za-z0-9_-]{1,50}$/.test(s) &&
  !["__proto__", "prototype", "constructor"].includes(s)
export function parseAutomationPlan(raw: unknown): AutomationPlan {
  if (!plain(raw)) return bad()
  keys(raw, ["schemaVersion", "name", "revision", "steps"])
  if (
    raw.schemaVersion !== 1 ||
    typeof raw.name !== "string" ||
    !raw.name.trim() ||
    raw.name.length > 80 ||
    !candidateRevisions.includes(raw.revision as CandidateRevision) ||
    !Array.isArray(raw.steps) ||
    raw.steps.length < 1 ||
    raw.steps.length > 8
  )
    return bad()
  let assertionCount = 0
  const steps = raw.steps.map((step: unknown): PlanStep => {
    if (!plain(step)) return bad()
    keys(step, ["input", "assertions"])
    if (
      !plain(step.input) ||
      Object.keys(step.input).length > 12 ||
      Object.entries(step.input).some(
        ([k, v]) => !safeSegment(k) || !scalar(v),
      ) ||
      !Array.isArray(step.assertions) ||
      step.assertions.length < 1 ||
      step.assertions.length > 5
    )
      return bad()
    const assertions = step.assertions.map((a: unknown): Assertion => {
      if (!plain(a)) return bad()
      keys(a, ["path", "operator", "expected"])
      if (
        typeof a.path !== "string" ||
        a.path.length > 120 ||
        !a.path.split(".").every(safeSegment) ||
        !(
          a.path === "status" ||
          a.path.startsWith("data.") ||
          uiPaths.includes(a.path as typeof uiPaths[number])
        ) ||
        !operators.includes(a.operator as Operator) ||
        !scalar(a.expected)
      )
        return bad()
      if (
        ["gte", "lte"].includes(String(a.operator)) &&
        typeof a.expected !== "number"
      )
        return bad()
      if (a.operator === "contains" && typeof a.expected !== "string")
        return bad()
      return {
        path: a.path,
        operator: a.operator as Operator,
        expected: a.expected,
      }
    })
    assertionCount += assertions.length
    return { input: step.input as Record<string, Scalar>, assertions }
  })
  if (assertionCount > 30) return bad()
  return {
    schemaVersion: 1,
    name: raw.name.trim(),
    revision: raw.revision as CandidateRevision,
    steps,
  }
}
function at(value: unknown, path: string) {
  let current = value
  for (const key of path.split(".")) {
    if (
      current === null ||
      typeof current !== "object" ||
      !Object.prototype.hasOwnProperty.call(current, key)
    )
      return { present: false, actual: null }
    current = (current as Record<string, unknown>)[key]
  }
  return { present: true, actual: current }
}
export function evaluateAssertions(
  assertions: Assertion[],
  observed: Observation,
): AssertionResult[] {
  return assertions.map((a) => {
    if (a.path.startsWith("ui.") && !observed.ui)
      return { ...a, outcome: "SKIPPED", present: false, actual: null }
    const { present, actual } = at(observed, a.path)
    let pass = false
    switch (a.operator) {
      case "exists":
        pass = present
        break
      case "missing":
        pass = !present
        break
      case "eq":
        pass = present && actual === a.expected
        break
      case "neq":
        pass = present && actual !== a.expected
        break
      case "gte":
        pass =
          present &&
          typeof actual === "number" &&
          typeof a.expected === "number" &&
          actual >= a.expected
        break
      case "lte":
        pass =
          present &&
          typeof actual === "number" &&
          typeof a.expected === "number" &&
          actual <= a.expected
        break
      case "contains":
        pass =
          present &&
          typeof actual === "string" &&
          typeof a.expected === "string" &&
          actual.includes(a.expected)
        break
    }
    // Missing is never equal to null. Large objects are represented rather than duplicated.
    const shown =
      actual !== null && typeof actual === "object"
        ? Array.isArray(actual)
          ? "[array]"
          : "[object]"
        : actual
    return { ...a, outcome: pass ? "PASSED" : "FAILED", present, actual: shown }
  })
}
export function summarizeAutomation(
  steps: { assertions: AssertionResult[] }[],
  totalSteps: number,
) {
  const all = steps.flatMap((s) => s.assertions)
  const passed = all.filter((a) => a.outcome === "PASSED").length
  const failed = all.filter((a) => a.outcome === "FAILED").length
  const skipped = all.filter((a) => a.outcome === "SKIPPED").length
  return {
    completedSteps: steps.length,
    totalSteps,
    passed,
    failed,
    skipped,
    status:
      steps.length < totalSteps
        ? "IN_PROGRESS"
        : failed
          ? "FAILED"
          : skipped
            ? "PARTIAL"
            : "PASSED",
  }
}
