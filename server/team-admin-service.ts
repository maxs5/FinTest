import { createHash, randomBytes } from "node:crypto"
import {
  LabError,
  type Database,
  type Queryable,
  type Row,
} from "./lab-service.ts"
import { practiceEmail, requireTeamRole, teamId } from "./team-access.ts"

const memberFields =
  "u.id,u.email,u.first_name AS name,u.status,COALESCE(q.role,'LEARNER') AS role"
const memberJoin =
  " FROM users u JOIN lab_recipients r ON r.user_id=u.id LEFT JOIN qa_team_roles q ON q.user_id=u.id"
async function member(tx: Queryable, id: string) {
  const { rows } = await tx.query<{
    id: string
    status: string
    role: string
  }>("SELECT " + memberFields + memberJoin + " WHERE u.id=$1 FOR UPDATE OF u", [
    id,
  ])
  if (!rows.length) throw new LabError(404, "MEMBER_NOT_FOUND")
  return rows[0]
}
async function record(
  tx: Queryable,
  owner: string,
  action: string,
  entity: string,
  id: string,
  requestId: string,
) {
  await tx.query(
    "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5::jsonb)",
    [owner, action, entity, id, JSON.stringify({ requestId })],
  )
}
export function createTeamAdminService(db: Database) {
  async function overview(owner: string) {
    return db.transaction(async (tx) => {
      await requireTeamRole(tx, owner, "ADMIN")
      const [members, invites, assignments] = await Promise.all([
        tx.query(
          "SELECT " +
            memberFields +
            memberJoin +
            " ORDER BY u.created_at DESC,u.id LIMIT 200",
        ),
        tx.query(
          "SELECT id,email,role,expires_at,consumed_at,revoked_at,created_at FROM qa_invites ORDER BY created_at DESC,id LIMIT 200",
        ),
        tx.query(
          "SELECT mentor_id,learner_id,created_at FROM qa_mentor_assignments ORDER BY created_at DESC",
        ),
      ])
      return {
        members: members.rows,
        invites: invites.rows,
        assignments: assignments.rows,
      }
    })
  }
  async function write(owner: string, input: Row, requestId: string) {
    return db.transaction(async (tx) => {
      await requireTeamRole(tx, owner, "ADMIN", true)
      if (input.action === "invite.create") {
        const email = practiceEmail(input.email),
          role = input.role
        if (role !== "LEARNER" && role !== "MENTOR")
          throw new LabError(400, "INVITE_ROLE_NOT_ALLOWED")
        if (
          (
            await tx.query("SELECT id FROM users WHERE lower(email)=$1", [
              email,
            ])
          ).rows.length
        )
          throw new LabError(409, "MEMBER_EXISTS")
        const active = await tx.query<{ n: number }>(
          "SELECT count(*)::int n FROM qa_invites WHERE consumed_at IS NULL AND revoked_at IS NULL AND expires_at>NOW()",
        )
        if (active.rows[0].n >= 50)
          throw new LabError(409, "ACTIVE_INVITE_LIMIT")
        await tx.query(
          "UPDATE qa_invites SET revoked_at=NOW() WHERE email=$1 AND consumed_at IS NULL AND revoked_at IS NULL AND role<>'ADMIN'",
          [email],
        )
        const code = randomBytes(32).toString("hex")
        const { rows } = await tx.query<{ id: string }>(
          "INSERT INTO qa_invites(code_hash,email,role,created_by,expires_at) VALUES($1,$2,$3,$4,NOW()+INTERVAL '48 hours') RETURNING id,email,role,expires_at",
          [createHash("sha256").update(code).digest("hex"), email, role, owner],
        )
        await record(
          tx,
          owner,
          "INVITE_CREATED",
          "invite",
          rows[0].id,
          requestId,
        )
        return { ...rows[0], code }
      }
      if (input.action === "invite.revoke") {
        const id = teamId(input.id)
        const { rows } = await tx.query(
          "UPDATE qa_invites SET revoked_at=NOW() WHERE id=$1 AND consumed_at IS NULL AND revoked_at IS NULL AND role<>'ADMIN' RETURNING id,revoked_at",
          [id],
        )
        if (!rows.length) throw new LabError(404, "INVITE_NOT_ACTIVE")
        await record(tx, owner, "INVITE_REVOKED", "invite", id, requestId)
        return rows[0]
      }
      if (input.action === "member.status") {
        const id = teamId(input.id),
          status = input.status
        if (status !== "ACTIVE" && status !== "BLOCKED")
          throw new LabError(400, "INVALID_STATUS")
        const target = await member(tx, id)
        if (target.role === "ADMIN" || id === owner)
          throw new LabError(403, "OWNER_PROTECTED")
        await tx.query(
          "UPDATE users SET status=$2,updated_at=NOW() WHERE id=$1",
          [id, status],
        )
        if (status === "BLOCKED") {
          await tx.query("DELETE FROM lab_sessions WHERE user_id=$1", [id])
          await tx.query(
            "UPDATE qa_oauth_tokens SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL",
            [id],
          )
        }
        await record(
          tx,
          owner,
          status === "BLOCKED" ? "MEMBER_BLOCKED" : "MEMBER_UNBLOCKED",
          "member",
          id,
          requestId,
        )
        return { id, status }
      }
      if (
        input.action === "mentor.assign" ||
        input.action === "mentor.unassign"
      ) {
        const mentorId = teamId(input.mentorId),
          learnerId = teamId(input.learnerId)
        if (mentorId === learnerId)
          throw new LabError(400, "INVALID_ASSIGNMENT")
        const mentor = await member(tx, mentorId),
          learner = await member(tx, learnerId)
        if (mentor.role !== "MENTOR" || learner.role !== "LEARNER")
          throw new LabError(400, "INVALID_ASSIGNMENT")
        if (input.action === "mentor.assign") {
          if (mentor.status !== "ACTIVE" || learner.status !== "ACTIVE")
            throw new LabError(409, "MEMBER_INACTIVE")
          await tx.query(
            "INSERT INTO qa_mentor_assignments(mentor_id,learner_id,created_by) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
            [mentorId, learnerId, owner],
          )
        } else {
          await tx.query(
            "DELETE FROM qa_mentor_assignments WHERE mentor_id=$1 AND learner_id=$2",
            [mentorId, learnerId],
          )
        }
        await record(
          tx,
          owner,
          input.action === "mentor.assign"
            ? "MENTOR_ASSIGNED"
            : "MENTOR_UNASSIGNED",
          "member",
          learnerId,
          requestId,
        )
        return {
          mentorId,
          learnerId,
          assigned: input.action === "mentor.assign",
        }
      }
      throw new LabError(400, "INVALID_ACTION")
    })
  }
  return { overview, write }
}
