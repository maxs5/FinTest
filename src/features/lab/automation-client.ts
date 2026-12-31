import type { CandidateRevision } from "../../../shared/candidate-revisions"
import type {
  AssertionResult,
  AutomationPlan,
  summarizeAutomation,
} from "../../../shared/custom-automation"
import { api } from "./client"

export type Summary = ReturnType<typeof summarizeAutomation>
type StepResult = {
  requestId: string
  index: number
  status: number
  transport?: "HTTP" | "MCP"
  data: unknown
  assertions: AssertionResult[]
}
export type Run = {
  id: string
  suiteBatchId?: string
  originTransport?: "HTTP" | "MCP"
  plan: AutomationPlan
  build: {
    environment: string
    commit: string | null
  }
  steps: StepResult[]
  summary: Summary
}
export type History = {
  remaining: number
  runs: {
    id: string
    name: string
    revision: CandidateRevision
    createdAt: string
    summary: Summary
  }[]
}
export function automationDetail(id: string) {
  return api<Run>("/api/automation?runId=" + encodeURIComponent(id))
}
export async function executeAutomation(
  current: Run,
  onUpdate: (value: Run) => void,
) {
  for (
    let index = current.summary.completedSteps;
    index < current.plan.steps.length;
    index++
  ) {
    const res = await fetch("/api/automation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "step", runId: current.id, index }),
    })
    const body = await res.json()
    const step = body.data?.step
    if (
      !step ||
      body.data.runId !== current.id ||
      step.index !== index ||
      step.status !== res.status ||
      step.requestId !== res.headers.get("x-request-id")
    )
      throw Error(body.error ?? "AUTOMATION_TRANSPORT_MISMATCH")
    current = {
      ...current,
      steps: [...current.steps, step],
      summary: body.data.summary,
    }
    onUpdate(current)
  }
  const saved = await automationDetail(current.id)
  onUpdate(saved)
  return saved
}

export function downloadAutomationJSON(value: unknown, filename: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  )
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
