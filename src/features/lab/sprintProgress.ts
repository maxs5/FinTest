import type { Workspace } from "./QaWorkspace"

// Progress counts stored, selected scope only; no claim of actual correctness or release readiness.
export function sprintProgress(
  workspace: Workspace,
  releaseId: string,
  requirementId: string,
) {
  const release = workspace.releases.find((r) => r.id === releaseId)
  const requirement = workspace.requirements.find((r) => r.id === requirementId)
  const cases = requirement
    ? workspace.cases.filter((c) => c.requirement_id === requirement.id)
    : []
  const caseIds = new Set(cases.map((c) => c.id))
  const runs = release
    ? workspace.runs.filter((r) => r.release_id === release.id)
    : []
  const manualRunIds = new Set(
    runs.filter((r) => r.source === "MANUAL").map((r) => r.id),
  )
  const manualResults = workspace.results.filter(
    (r) => r.case_id && caseIds.has(r.case_id) && manualRunIds.has(r.run_id),
  )
  const recorded = manualResults.filter(
    (r) =>
      ["PASSED", "FAILED"].includes(r.status) && Boolean(r.evidence?.trim()),
  )
  const withRequestId = recorded.filter((r) => r.request_id)
  const failureIds = new Set(
    manualResults.filter((r) => r.status === "FAILED").map((r) => r.id),
  )
  const bugs = workspace.bugs.filter((b) => failureIds.has(b.result_id))
  const bugsWithVerifiedRetest = bugs.filter(
    (b) =>
      b.status === "VERIFIED" &&
      b.retest_result_id &&
      workspace.results.some(
        (r) =>
          r.id === b.retest_result_id &&
          r.status === "PASSED" &&
          r.case_id &&
          r.case_id ===
            manualResults.find((f) => f.id === b.result_id)?.case_id,
      ),
  )
  const importedRunIds = new Set(
    runs.filter((r) => r.source === "IMPORTED").map((r) => r.id),
  )
  const linkedImportedResults = workspace.results.filter(
    (r) => r.case_id && caseIds.has(r.case_id) && importedRunIds.has(r.run_id),
  )
  const importedSuites = [
    "kafka",
    "logs",
    "security",
    "performance",
    "correlation",
  ].map((suite) => ({
    suite,
    count: runs.filter(
      (r) =>
        r.source === "IMPORTED" && r.title === "Imported " + suite + " report",
    ).length,
  }))
  return {
    release,
    requirement,
    cases: cases.length,
    manualRuns: manualRunIds.size,
    manualResults: manualResults.length,
    recorded: recorded.length,
    withRequestId: withRequestId.length,
    failures: failureIds.size,
    documentedFailures: new Set(bugs.map((b) => b.result_id)).size,
    bugs: bugs.length,
    verifiedRetests: bugsWithVerifiedRetest.length,
    linkedImportedResults: linkedImportedResults.length,
    importedSuites,
  }
}
