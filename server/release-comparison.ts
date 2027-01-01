import { LabError } from "./lab-service.ts"
import { releaseReadiness } from "./release-readiness.ts"

type Workspace = Parameters<typeof releaseReadiness>[0]

/** Both releases use one owned workspace snapshot, identical current case IDs and declared environment. */
export function releaseReport(
  workspace: Workspace,
  releaseId: unknown,
  environment: unknown,
  requirementIds: unknown,
  baselineReleaseId?: unknown,
) {
  const target = releaseReadiness(
    workspace,
    releaseId,
    environment,
    requirementIds,
  )
  if (baselineReleaseId === undefined || baselineReleaseId === null)
    return { ...target, comparison: undefined }
  const baseline = releaseReadiness(
    workspace,
    baselineReleaseId,
    environment,
    requirementIds,
  )
  if (baseline.releaseId === target.releaseId)
    throw new LabError(400, "INVALID_RELEASE_SCOPE")

  const baselineCases = new Map(
    baseline.matrix.flatMap((req) => req.cases.map((c) => [c.id, c] as const)),
  )
  const counts = {
    REGRESSION: 0,
    COVERAGE_GAP: 0,
    NEW_PASS: 0,
    UNCHANGED: 0,
    OTHER_CHANGE: 0,
  }
  const rows = target.matrix.flatMap((req) =>
    req.cases.map((c) => {
      const previous = baselineCases.get(c.id)!
      const change: keyof typeof counts =
        previous.outcome === c.outcome
          ? "UNCHANGED"
          : previous.outcome === "PASSED" && c.outcome === "FAILED"
            ? "REGRESSION"
            : previous.outcome === "PASSED"
              ? "COVERAGE_GAP"
              : c.outcome === "PASSED"
                ? "NEW_PASS"
                : "OTHER_CHANGE"
      counts[change]++
      return {
        requirementId: req.id,
        requirementTitle: req.title,
        caseId: c.id,
        caseTitle: c.title,
        priority: c.priority,
        change,
        baseline: { outcome: previous.outcome, latest: previous.latest },
        target: { outcome: c.outcome, latest: c.latest },
      }
    }),
  )
  return {
    ...target,
    comparison: {
      baseline: {
        releaseId: baseline.releaseId,
        releaseTitle: baseline.releaseTitle,
        decision: baseline.decision,
        blockers: baseline.blockers,
        review: baseline.review,
        summary: baseline.summary,
      },
      counts,
      targetNonpass: rows.filter((row) => row.target.outcome !== "PASSED")
        .length,
      rows,
    },
  }
}

export type ReleaseReport = ReturnType<typeof releaseReport>
