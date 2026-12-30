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

type Member = {
  id: string
  email: string
  name: string
  status: string
  role: "ADMIN" | "MENTOR" | "LEARNER"
}
type Invite = {
  id: string
  email: string
  role: string
  expires_at: string
  consumed_at: string | null
  revoked_at: string | null
}
type Assignment = {
  mentor_id: string
  learner_id: string
}
type TeamData = {
  members: Member[]
  invites: Invite[]
  assignments: Assignment[]
}
type InviteReceipt = {
  code: string
  email: string
  expires_at: string
}
const inviteStatus = (i: Invite) =>
  i.consumed_at
    ? "Used"
    : i.revoked_at
      ? "Revoked"
      : Date.parse(i.expires_at) <= Date.now()
        ? "Expired"
        : "Active"

export function TeamAdminPanel() {
  const { data, error, loading, reload } = useRead<TeamData>("/api/team")
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(""),
    [receipt, setReceipt] = useState<InviteReceipt | null>(null)
  const [mentor, setMentor] = useState(""),
    [learner, setLearner] = useState("")
  async function act(input: Record<string, unknown>) {
    if (busy) return false
    setBusy(true)
    setFailure("")
    try {
      const response = await api<InviteReceipt>("/api/team", {
        method: "POST",
        body: JSON.stringify(input),
      })
      if (input.action === "invite.create") setReceipt(response)
      await reload()
      return true
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Request failed")
      return false
    } finally {
      setBusy(false)
    }
  }
  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget,
      values = new FormData(form)
    if (
      await act({
        action: "invite.create",
        email: values.get("email"),
        role: values.get("role"),
      })
    )
      form.reset()
  }
  const name = (id: string) =>
    data?.members.find((m) => m.id === id)?.name ?? "Member"
  return (
    <div className="space-y-5">
      <PageHeader
        title="Team administration"
        eyebrow="Owner only"
        description="Manage invitations, team access and mentor assignments. Student QA and bank data are not exposed here."
        actions={
          <Button
            variant="secondary"
            disabled={loading || busy}
            onClick={() => void reload()}
          >
            Refresh
          </Button>
        }
      />
      <ErrorText message={error || failure} />
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Create invitation</h2>
        <form
          className="grid gap-3 md:grid-cols-[2fr_1fr_auto] md:items-end"
          onSubmit={invite}
        >
          <Field label="Practice email">
            <input
              name="email"
              type="email"
              placeholder="learner@example.test"
              className={inputClass}
              required
              maxLength={120}
            />
          </Field>
          <Field label="Role">
            <select aria-label="Role" name="role" className={inputClass}>
              <option value="LEARNER">Learner</option>
              <option value="MENTOR">Mentor</option>
            </select>
          </Field>
          <Button type="submit" disabled={busy}>
            Create invite
          </Button>
        </form>
        {receipt && (
          <div className="space-y-2 rounded-xl border border-line bg-panel p-4">
            <p className="font-semibold">Invitation code (shown once)</p>
            <p className="text-sm">
              {receipt.email} · expires{" "}
              {new Date(receipt.expires_at).toLocaleString()}
            </p>
            <code className="block select-all break-all text-sm">
              {receipt.code}
            </code>
            <p className="text-xs text-muted">
              Send only to the intended person; no real email or password
              required.
            </p>
            <Button variant="secondary" onClick={() => setReceipt(null)}>
              Hide code
            </Button>
          </div>
        )}
      </Card>
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Members</h2>
        {loading && <p role="status">Loading team…</p>}
        {data?.members.map((m) => (
          <div
            key={m.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3"
          >
            <div>
              <p className="font-semibold">{m.name}</p>
              <p className="text-xs text-muted break-all">{m.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{m.role}</Badge>
              <Badge tone={m.status === "ACTIVE" ? "success" : "warning"}>
                {m.status}
              </Badge>
              {m.role !== "ADMIN" && (
                <Button
                  variant={m.status === "ACTIVE" ? "danger" : "secondary"}
                  disabled={busy}
                  onClick={() => {
                    const status = m.status === "ACTIVE" ? "BLOCKED" : "ACTIVE"
                    if (
                      window.confirm(
                        (status === "BLOCKED"
                          ? "Block access and revoke sessions for "
                          : "Restore access for ") +
                          m.email +
                          "?",
                      )
                    )
                      void act({ action: "member.status", id: m.id, status })
                  }}
                >
                  {m.status === "ACTIVE" ? "Block" : "Unblock"}
                </Button>
              )}
            </div>
          </div>
        ))}
      </Card>
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Mentor assignments</h2>
        <form
          className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end"
          onSubmit={(e) => {
            e.preventDefault()
            void act({
              action: "mentor.assign",
              mentorId: mentor,
              learnerId: learner,
            })
          }}
        >
          <Field label="Mentor">
            <select
              aria-label="Mentor"
              className={inputClass}
              value={mentor}
              onChange={(e) => setMentor(e.target.value)}
              required
            >
              <option value="">Select mentor…</option>
              {data?.members
                .filter((m) => m.role === "MENTOR" && m.status === "ACTIVE")
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.email})
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Learner">
            <select
              aria-label="Learner"
              className={inputClass}
              value={learner}
              onChange={(e) => setLearner(e.target.value)}
              required
            >
              <option value="">Select learner…</option>
              {data?.members
                .filter((m) => m.role === "LEARNER" && m.status === "ACTIVE")
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.email})
                  </option>
                ))}
            </select>
          </Field>
          <Button type="submit" disabled={busy || !mentor || !learner}>
            Assign mentor
          </Button>
        </form>
        {data?.assignments.map((x) => (
          <div
            key={x.mentor_id + x.learner_id}
            className="flex items-center justify-between gap-3 border-b border-line pb-3"
          >
            <span>
              {name(x.mentor_id)} → {name(x.learner_id)}
            </span>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void act({
                  action: "mentor.unassign",
                  mentorId: x.mentor_id,
                  learnerId: x.learner_id,
                })
              }
            >
              Remove assignment
            </Button>
          </div>
        ))}
      </Card>
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Invitations</h2>
        {data?.invites.map((i) => (
          <div
            key={i.id}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"
          >
            <div>
              <p className="break-all font-medium">{i.email}</p>
              <p className="text-xs text-muted">
                {i.role} · {new Date(i.expires_at).toLocaleString()}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge>{inviteStatus(i)}</Badge>
              {inviteStatus(i) === "Active" && i.role !== "ADMIN" && (
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() =>
                    void act({ action: "invite.revoke", id: i.id })
                  }
                >
                  Revoke
                </Button>
              )}
            </div>
          </div>
        ))}
      </Card>
    </div>
  )
}
