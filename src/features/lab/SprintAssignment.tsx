import { useContext, useRef, useState } from "react"
import { Card, Button, Field, inputClass, Badge } from "../../components/ui"
import { LanguageContext, useTranslation } from "../../i18n/Language"
import { api } from "./client"
import type { Workspace } from "./QaWorkspace"
import {
  assignmentDraft,
  assignmentPrefix,
  sprintAssignments,
} from "./sprintAssignments"

export function SprintAssignment({
  workspace,
  onSaved,
}: {
  workspace: Workspace
  onSaved: (id: string) => Promise<void>
}) {
  const tr = useTranslation()
  const { language } = useContext(LanguageContext)
  const [taskId, setTaskId] = useState(sprintAssignments[0].id)
  const current =
    sprintAssignments.find((a) => a.id === taskId) ?? sprintAssignments[0]
  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold">{tr("Simulated team lead assignments")}</h2>
      <p className="text-sm text-muted">
        {tr(
          "Choose a short ticket, write your questions, obtain the scripted clarification and record your own requirement. A scope change comes after the first draft; no defect answers are provided.",
        )}
      </p>
      <Field label={tr("Training ticket")}>
        <select
          className={inputClass}
          value={taskId}
          onChange={(e) => setTaskId(e.target.value)}
        >
          {sprintAssignments.map((a) => (
            <option key={a.id} value={a.id}>
              {a.id} · {a.title[language]}
            </option>
          ))}
        </select>
      </Field>
      <AssignmentWork
        key={current.id}
        assignment={current}
        workspace={workspace}
        onSaved={onSaved}
      />
    </Card>
  )
}
function AssignmentWork({
  assignment,
  workspace,
  onSaved,
}: {
  assignment: typeof sprintAssignments[number]
  workspace: Workspace
  onSaved: (id: string) => Promise<void>
}) {
  const tr = useTranslation()
  const { language } = useContext(LanguageContext)
  const baseline = workspace.requirements.find((r) =>
    r.title.startsWith(assignmentPrefix(assignment.id, 1)),
  )
  const change = workspace.requirements.find((r) =>
    r.title.startsWith(assignmentPrefix(assignment.id, 2)),
  )
  const [revision, setRevision] = useState<1 | 2>(1)
  const [questions, setQuestions] = useState("")
  const [conditions, setConditions] = useState("")
  const [clarified, setClarified] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const busy = useRef(false)
  const existing = revision === 1 ? baseline : change
  function choose(next: 1 | 2) {
    setRevision(next)
    setQuestions("")
    setConditions("")
    setClarified(false)
    setError("")
  }
  async function save() {
    if (
      busy.current ||
      existing ||
      !clarified ||
      !questions.trim() ||
      !conditions.trim() ||
      (revision === 2 && !baseline)
    )
      return
    busy.current = true
    setPending(true)
    setError("")
    try {
      const stored = await api<{ id: string }>("/api/qa", {
        method: "POST",
        body: JSON.stringify({
          action: "requirement.create",
          ...assignmentDraft(
            assignment,
            language,
            revision,
            questions,
            conditions,
            baseline?.id,
          ),
        }),
      })
      await onSaved(stored.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  return (
    <div className="space-y-3">
      <p className="text-sm">{assignment.brief[language]}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => choose(1)}
          disabled={pending}
          aria-pressed={revision === 1}
        >
          {tr("Initial scope")}
        </Button>
        <Button
          variant="secondary"
          onClick={() => choose(2)}
          disabled={pending || !baseline}
          aria-pressed={revision === 2}
        >
          {tr("Scope change")}
        </Button>
      </div>
      {revision === 2 && (
        <p className="text-sm rounded-lg bg-panel border border-line p-3">
          {assignment.change[language]}
        </p>
      )}
      {existing ? (
        <div className="space-y-2">
          <Badge>{existing.status}</Badge>
          <p className="text-sm font-semibold">{existing.title}</p>
          <p className="text-sm whitespace-pre-wrap break-words">
            {existing.specification}
          </p>
          <Button onClick={() => void onSaved(existing.id)}>
            {tr("Use saved requirement")}
          </Button>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <Field label={tr("Questions for the lead")}>
            <textarea
              className={inputClass + " min-h-20"}
              maxLength={800}
              value={questions}
              disabled={pending}
              onChange={(e) => setQuestions(e.target.value)}
              required
            />
          </Field>
          <Button
            type="button"
            variant="secondary"
            disabled={!questions.trim() || pending}
            onClick={() => setClarified(true)}
          >
            {tr("Read simulated clarification")}
          </Button>
          {clarified && (
            <>
              <p className="text-sm rounded-lg bg-panel border border-line p-3">
                {assignment.clarification[language]}
              </p>
              <Field label={tr("Your acceptance conditions")}>
                <textarea
                  className={inputClass + " min-h-24"}
                  maxLength={1800}
                  value={conditions}
                  disabled={pending}
                  onChange={(e) => setConditions(e.target.value)}
                  required
                />
              </Field>
              <Button
                type="submit"
                disabled={pending || !questions.trim() || !conditions.trim()}
              >
                {tr("Save requirement draft")}
              </Button>
            </>
          )}
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
