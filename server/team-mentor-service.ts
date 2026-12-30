import {
  LabError,
  type Database,
  type Queryable,
  type Row,
} from "./lab-service.ts"
import { readQaWorkspace } from "./qa-service.ts"
import { requireTeamRole, teamId } from "./team-access.ts"

const targets = {
  requirement: "qa_requirements",
  case: "qa_cases",
  release: "qa_releases",
  run: "qa_runs",
  result: "qa_results",
  bug: "qa_bugs",
} as const

async function requireAssignment(
  tx: Queryable,
  mentor: string,
  learner: string,
) {
  const { rows } = await tx.query(
    "SELECT a.learner_id FROM qa_mentor_assignments a JOIN users u ON u.id=a.learner_id WHERE a.mentor_id=$1 AND a.learner_id=$2 AND u.status='ACTIVE' AND NOT EXISTS (SELECT 1 FROM qa_team_roles q WHERE q.user_id=u.id) FOR SHARE OF a,u",
    [mentor, learner],
  )
  if (!rows.length) throw new LabError(404, "ASSIGNMENT_NOT_FOUND")
}
async function comments(tx: Queryable, learner: string) {
  return (
    await tx.query(
      "SELECT c.id,c.mentor_id,c.learner_id,c.target_type,c.target_id,c.body,c.created_at,u.first_name AS mentor_name FROM qa_mentor_comments c JOIN users u ON u.id=c.mentor_id WHERE c.learner_id=$1 ORDER BY c.created_at DESC,c.id LIMIT 200",
      [learner],
    )
  ).rows
}
export function createTeamMentorService(db: Database) {
  async function overview(user: string, role: string) {
    return db.transaction(async (tx) => {
      if (role === "LEARNER") {
        return { learners: [], comments: await comments(tx, user) }
      }
      await requireTeamRole(tx, user, "MENTOR")
      const { rows } = await tx.query(
        "SELECT u.id,u.first_name AS name,u.email FROM qa_mentor_assignments a JOIN users u ON u.id=a.learner_id WHERE a.mentor_id=$1 AND u.status='ACTIVE' AND NOT EXISTS (SELECT 1 FROM qa_team_roles q WHERE q.user_id=u.id) ORDER BY u.first_name,u.id",
        [user],
      )
      return { learners: rows, comments: [] }
    })
  }
  async function write(mentor: string, input: Row, requestId: string) {
    return db.transaction(async (tx) => {
      await requireTeamRole(tx, mentor, "MENTOR")
      const learner = teamId(input.learnerId)
      await requireAssignment(tx, mentor, learner)
      if (input.action === "workspace.read") {
        return {
          workspace: await readQaWorkspace(tx, learner),
          comments: await comments(tx, learner),
        }
      }
      if (input.action === "comment.create") {
        const type = input.targetType,
          id = teamId(input.targetId),
          body = input.body
        if (
          typeof type !== "string" ||
          !Object.prototype.hasOwnProperty.call(targets, type) ||
          typeof body !== "string" ||
          !body.trim() ||
          body.length > 2000
        )
          throw new LabError(400, "INVALID_COMMENT")
        const target = await tx.query(
          "SELECT id FROM " +
            targets[(type as keyof typeof targets)] +
            " WHERE id=$1 AND user_id=$2",
          [id, learner],
        )
        if (!target.rows.length) throw new LabError(404, "QA_RECORD_NOT_FOUND")
        // Serialize the cap per learner, including comments by other mentors.
        await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
          "fintest:mentor-comments:" + learner,
        ])
        const { rows: counts } = await tx.query<{ n: number }>(
          "SELECT count(*)::int n FROM qa_mentor_comments WHERE learner_id=$1",
          [learner],
        )
        if (counts[0].n >= 200) throw new LabError(409, "COMMENT_LIMIT")
        const { rows } = await tx.query<{ id: string }>(
          "INSERT INTO qa_mentor_comments(mentor_id,learner_id,target_type,target_id,body) VALUES($1,$2,$3,$4,$5) RETURNING id,mentor_id,learner_id,target_type,target_id,body,created_at",
          [mentor, learner, type, id, body.trim()],
        )
        await tx.query(
          "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,'MENTOR_COMMENT_ADDED','comment',$2,$3::jsonb)",
          [mentor, rows[0].id, JSON.stringify({ requestId })],
        )
        return rows[0]
      }
      throw new LabError(400, "INVALID_ACTION")
    })
  }
  return { overview, write }
}
