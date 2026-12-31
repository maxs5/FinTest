export type CheckStatus = "PASSED" | "FAILED" | "SKIPPED"
export type ConsistencyResult = {
  id: string
  status: CheckStatus
  observed: number
  issueCount: number
  issueIds: string[]
  truncated: boolean
  durationMs: number
}
export type ConsistencyReport = {
  runId: string
  capturedAt: string
  rowLimit: number
  status: "PASSED" | "FAILED" | "PASSED_WITH_SKIPS" | "NO_DATA"
  checks: ConsistencyResult[]
}
