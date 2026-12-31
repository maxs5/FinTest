import { useTranslation } from "../../i18n/Language"
import { useState, type FormEvent } from "react"
import {
  Button,
  Card,
  Field,
  inputClass,
  PageHeader,
  Badge,
} from "../../components/ui"
import { api } from "./client"
import { ErrorText, useRead } from "./BankingPages"
import type { Workspace } from "./QaWorkspace"

type Feedback = {
  id: string
  learner_id: string
  mentor_id: string
  target_id: string
  target_type: string
  body: string
  mentor_name: string
  created_at: string
}
type Learner = {
  id: string
  name: string
  email: string
}
type Overview = {
  learners: Learner[]
  comments: Feedback[]
}
type Review = {
  workspace: Workspace
  comments: Feedback[]
}
const sections = [
  ["Requirements", "requirements", "requirement"],
  ["Test cases", "cases", "case"],
  ["Releases", "releases", "release"],
  ["Test runs", "runs", "run"],
  ["Results", "results", "result"],
  ["Defects", "bugs", "bug"],
] as const

function FeedbackList({ comments }: { comments: Feedback[] }) {
  const tr = useTranslation()

  return (
    <div className="space-y-2">
      {comments.length === 0 && (
        <p className="text-sm text-muted">{tr("No comments yet.")}</p>
      )}
      {comments.map((c) => (
        <Card key={c.id} className="p-3">
          <p className="text-xs text-muted">
            {c.mentor_name} · {c.target_type} ·{" "}
            {new Date(c.created_at).toLocaleString()}
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words">{c.body}</p>
          <code className="text-xs text-muted break-all">{c.target_id}</code>
        </Card>
      ))}
    </div>
  )
}
export function MentorFeedback() {
  const tr = useTranslation()

  const { data, error, loading, reload } = useRead<Overview>("/api/mentor")
  return (
    <div className="space-y-5">
      <PageHeader
        title={tr("Mentor feedback")}
        description={tr(
          "Comments on your own QA artifacts. Your mentor cannot edit or delete your work.",
        )}
        actions={
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => void reload()}
          >
            {tr("Refresh")}
          </Button>
        }
      />
      <ErrorText message={error} />
      <FeedbackList comments={data?.comments ?? []} />
    </div>
  )
}
export function MentorPanel() {
  const tr = useTranslation()

  const { data, error, loading, reload } = useRead<Overview>("/api/mentor")
  const [learner, setLearner] = useState(""),
    [review, setReview] = useState<Review | null>(null)
  const [failure, setFailure] = useState(""),
    [busy, setBusy] = useState(false),
    [target, setTarget] = useState("")
  const [body, setBody] = useState("")
  async function load(id = learner) {
    if (!id) return
    setFailure("")
    setBusy(true)
    setReview(null)
    try {
      setReview(
        await api<Review>("/api/mentor", {
          method: "POST",
          body: JSON.stringify({ action: "workspace.read", learnerId: id }),
        }),
      )
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Request failed")
    } finally {
      setBusy(false)
    }
  }
  async function comment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!target || !body.trim() || busy) return
    const [targetType, targetId] = target.split(":")
    setBusy(true)
    setFailure("")
    try {
      await api("/api/mentor", {
        method: "POST",
        body: JSON.stringify({
          action: "comment.create",
          learnerId: learner,
          targetType,
          targetId,
          body,
        }),
      })
      setBody("")
      setTarget("")
      await load()
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Request failed")
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={tr("Mentor workspace")}
        eyebrow={tr("Assigned learners only")}
        description={tr(
          "Review QA work and leave comments. The learner's bank, login and edit controls are intentionally unavailable.",
        )}
        actions={
          <Button
            variant="secondary"
            disabled={loading || busy}
            onClick={() => {
              setReview(null)
              setLearner("")
              setTarget("")
              setBody("")
              void reload()
            }}
          >
            {tr("Refresh assignments")}
          </Button>
        }
      />
      <ErrorText message={error || failure} />
      <Card className="p-5">
        <Field label={tr("Assigned learner")}>
          <select
            aria-label={tr("Assigned learner")}
            className={inputClass}
            value={learner}
            disabled={busy}
            onChange={(e) => {
              const id = e.target.value
              setLearner(id)
              setReview(null)
              setTarget("")
              setBody("")
              if (id) void load(id)
            }}
          >
            <option value="">{tr("Select learner…")}</option>
            {data?.learners.map((l) => (
              <option value={l.id} key={l.id}>
                {l.name} ({l.email})
              </option>
            ))}
          </select>
        </Field>
        {data?.learners.length === 0 && (
          <p className="mt-2 text-sm text-muted">
            {tr("No learner assigned.")}
          </p>
        )}
      </Card>
      {review && (
        <>
          <Card className="p-5 space-y-3">
            <h2 className="font-semibold">{tr("Leave QA feedback")}</h2>
            <form className="space-y-3" onSubmit={comment}>
              <Field label={tr("QA artifact")}>
                <select
                  aria-label={tr("QA artifact")}
                  className={inputClass}
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  required
                  disabled={busy}
                >
                  <option value="">{tr("Select artifact…")}</option>
                  {sections.map(([label, key, type]) => (
                    <optgroup key={key} label={tr(label)}>
                      {review.workspace[key].map((item) => (
                        <option key={item.id} value={type + ":" + item.id}>
                          {item.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label={tr("Comment")}>
                <textarea
                  className={inputClass}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  required
                  maxLength={2000}
                  disabled={busy}
                />
              </Field>
              <Button type="submit" disabled={busy || !target || !body.trim()}>
                {tr("Post comment")}
              </Button>
            </form>
          </Card>
          {sections.map(([label, key]) => (
            <Card className="p-5 space-y-3" key={key}>
              <h2 className="font-semibold">
                {tr(label)} <Badge>{review.workspace[key].length}</Badge>
              </h2>
              {review.workspace[key].map((item) => (
                <details
                  className="border border-line rounded-lg p-3"
                  key={item.id}
                >
                  <summary className="font-semibold cursor-pointer">
                    {item.title}
                  </summary>
                  <dl className="mt-2 space-y-2 text-sm">
                    {Object.entries(item)
                      .filter(
                        ([name, value]) =>
                          !["title", "user_id"].includes(name) &&
                          value !== null &&
                          value !== "",
                      )
                      .map(([name, value]) => (
                        <div key={name}>
                          <dt className="font-semibold text-xs text-muted">
                            {name.replace(/_/g, " ")}
                          </dt>
                          <dd className="whitespace-pre-wrap break-all">
                            {String(value)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </details>
              ))}
            </Card>
          ))}
          <h2 className="font-semibold">{tr("Feedback history")}</h2>
          <FeedbackList comments={review.comments} />
        </>
      )}
    </div>
  )
}
