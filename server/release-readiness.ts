import { LabError, type Row } from "./lab-service.ts"

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export const releaseEnvironments = ["LOCAL", "QA", "STAGE"] as const
type Environment = typeof releaseEnvironments[number]
type Workspace = {
  requirements: Row[]
  cases: Row[]
  releases: Row[]
  runs: Row[]
  results: Row[]
  bugs: Row[]
}
const outcomes = ["PASSED", "FAILED", "BLOCKED", "SKIPPED", "NOT_RUN"] as const
type Outcome = typeof outcomes[number]
type Reason = "DRAFT_REQUIREMENT" | "MISSING_CASES" | "INCOMPLETE_OR_FAILED" | "BLOCKING_DEFECT" | "UNLINKED_NONPASS" | "IMPORTED_PASS" | "MISSING_EVIDENCE" | "OTHER_OPEN_DEFECT"
const text = (value: unknown) => (typeof value === "string" ? value : "")
const date = (value: unknown) =>
  value instanceof Date ? value.toISOString() : text(value)
const timestamp = (row: Row) => Date.parse(date(row.created_at)) || 0
// At identical timestamps, prefer the worse outcome, then make ties deterministic.
const rank: Record<string, number> = {
  FAILED: 4,
  BLOCKED: 3,
  SKIPPED: 2,
  PASSED: 1,
}
const compareLatest = (a: Row, b: Row) =>
  timestamp(b) - timestamp(a) ||
  (rank[text(b.status)] ?? 5) - (rank[text(a.status)] ?? 5) ||
  text(a.id).localeCompare(text(b.id))

/** Explicit scope over the authenticated learner's consistent workspace snapshot. No deployment or write. */
export function releaseReadiness(
  workspace: Workspace,
  releaseId: unknown,
  environment: unknown,
  requirementIds: unknown,
) {
  if (
    typeof releaseId !== "string" ||
    !uuid.test(releaseId) ||
    !releaseEnvironments.includes(environment as Environment) ||
    !Array.isArray(requirementIds) ||
    !requirementIds.length ||
    requirementIds.length > 60 ||
    requirementIds.some((v) => typeof v !== "string" || !uuid.test(v))
  )
    throw new LabError(400, "INVALID_RELEASE_SCOPE")
  const ids = (requirementIds as string[]).map((v) => v.toLowerCase())
  if (new Set(ids).size !== ids.length)
    throw new LabError(400, "INVALID_RELEASE_SCOPE")
  const release = workspace.releases.find(
    (r) => r.id === releaseId.toLowerCase(),
  )
  const requirements = ids.map((id) =>
    workspace.requirements.find((r) => r.id === id),
  )
  if (!release || requirements.some((r) => !r))
    throw new LabError(404, "QA_RECORD_NOT_FOUND")
  const runs = new Map(
    workspace.runs
      .filter(
        (r) => r.release_id === release.id && r.environment === environment,
      )
      .map((r) => [r.id, r]),
  )
  const scope = new Set(ids)
  const cases = workspace.cases.filter((c) => scope.has(text(c.requirement_id)))
  const caseIds = new Set(cases.map((c) => c.id))
  const relevant = workspace.results.filter((r) => runs.has(r.run_id))
  const resultMap = new Map<unknown, Row[]>()
  for (const r of relevant) {
    if (!caseIds.has(r.case_id)) continue
    const list = resultMap.get(r.case_id) ?? []
    list.push(r)
    resultMap.set(r.case_id, list)
  }
  const counts = { PASSED: 0, FAILED: 0, BLOCKED: 0, SKIPPED: 0, NOT_RUN: 0 }
  const blockers = new Set<Reason>(),
    review = new Set<Reason>()
  const matrix = requirements.map((requirement) => {
    const req = requirement!
    const planned = cases.filter((c) => c.requirement_id === req.id)
    if (req.status !== "READY") blockers.add("DRAFT_REQUIREMENT")
    if (!planned.length) blockers.add("MISSING_CASES")
    return {
      id: text(req.id),
      title: text(req.title),
      status: text(req.status),
      cases: planned.map((c) => {
        const latest = resultMap.get(c.id)?.sort(compareLatest)[0]
        const outcome =
          latest && outcomes.includes(latest.status as Outcome)
            ? latest.status as Outcome
            : "NOT_RUN"
        counts[outcome]++
        if (outcome !== "PASSED") blockers.add("INCOMPLETE_OR_FAILED")
        const run = latest ? runs.get(latest.run_id) : undefined
        const hasEvidence = !!(
          latest &&
          (text(latest.evidence).trim() || text(latest.request_id))
        )
        if (outcome === "PASSED" && run?.source !== "MANUAL")
          review.add("IMPORTED_PASS")
        if (outcome === "PASSED" && run?.source === "MANUAL" && !hasEvidence)
          review.add("MISSING_EVIDENCE")
        return {
          id: text(c.id),
          title: text(c.title),
          priority: text(c.priority),
          outcome,
          latest:
            latest && run
              ? {
                  id: text(latest.id),
                  runId: text(run.id),
                  runTitle: text(run.title),
                  source: text(run.source),
                  createdAt: date(latest.created_at),
                  requestId: text(latest.request_id) || null,
                  hasEvidence,
                }
              : null,
        }
      }),
    }
  })
  // Any unverified defect tied to a scoped case is relevant even from another release/environment.
  const originalResults = new Map(workspace.results.map((r) => [r.id, r]))
  const defects = workspace.bugs.flatMap((b) => {
    const original = originalResults.get(b.result_id)
    if (!original || !caseIds.has(original.case_id) || b.status === "VERIFIED")
      return []
    const blocking = b.severity === "HIGH" || b.severity === "CRITICAL"
    if (blocking) blockers.add("BLOCKING_DEFECT")
    else review.add("OTHER_OPEN_DEFECT")
    return [
      {
        id: text(b.id),
        caseId: text(original.case_id),
        title: text(b.title),
        severity: text(b.severity),
        status: text(b.status),
        blocking,
      },
    ]
  })
  // An unlinked failing/blocked/skipped check cannot be safely attributed to an excluded requirement.
  const unmapped = relevant.filter((r) => !r.case_id)
  const unmappedNonpass = unmapped.filter((r) => r.status !== "PASSED")
  if (unmappedNonpass.length) blockers.add("UNLINKED_NONPASS")
  const excludedResults = relevant.filter(
    (r) => r.case_id && !caseIds.has(r.case_id),
  ).length
  return {
    releaseId: text(release.id),
    releaseTitle: text(release.title),
    environment: environment as Environment,
    requirementIds: ids,
    generatedAt: new Date().toISOString(),
    decision: blockers.size
      ? "BLOCKED" as const
      : review.size
        ? "REVIEW_REQUIRED" as const
        : "READY_FOR_REVIEW" as const,
    blockers: [...blockers],
    review: [...review],
    summary: {
      requirements: matrix.length,
      covered: matrix.filter((r) => r.cases.length).length,
      plannedCases: cases.length,
      matchingRuns: runs.size,
      counts,
      unresolvedDefects: defects.length,
      blockingDefects: defects.filter((b) => b.blocking).length,
      unmappedResults: unmapped.length,
      excludedResults,
    },
    matrix,
    defects,
    unmappedNonpass: unmappedNonpass.map((r) => ({
      id: text(r.id),
      title: text(r.title),
      outcome: text(r.status),
      runId: text(r.run_id),
    })),
  }
}
export type ReleaseReadiness = ReturnType<typeof releaseReadiness>
