import { LabError, type Queryable } from "./lab-service.ts"

export type TeamRole = "LEARNER" | "MENTOR" | "ADMIN"
export const teamUuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function teamId(value: unknown) {
  if (typeof value !== "string" || !teamUuid.test(value))
    throw new LabError(400, "INVALID_ID")
  return value
}
export function practiceEmail(value: unknown) {
  if (typeof value !== "string") throw new LabError(400, "USE_TEST_EMAIL")
  const email = value.trim().toLowerCase()
  if (
    email.length > 120 ||
    !/^[a-z0-9._+-]+@[a-z0-9.-]+\.test$/.test(email) ||
    email.endsWith("@recipient.test")
  )
    throw new LabError(400, "USE_TEST_EMAIL")
  return email
}

export async function requireTeamRole(
  tx: Queryable,
  userId: string,
  role: "ADMIN" | "MENTOR",
  write = false,
) {
  const { rows } = await tx.query(
    "SELECT u.id FROM users u JOIN qa_team_roles q ON q.user_id=u.id WHERE u.id=$1 AND q.role=$2 AND u.status='ACTIVE' FOR " +
      (write ? "UPDATE" : "SHARE") +
      " OF u,q",
    [userId, role],
  )
  if (!rows.length) throw new LabError(403, "TEAM_ACCESS_DENIED")
}
