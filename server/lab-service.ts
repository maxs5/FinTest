import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto"
import { publishBankEvent } from "./event-outbox.ts"
import { seedBankWorkspace } from "./bank-fixture.ts"

export type Row = Record<string, unknown>
export interface Queryable {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<{
    rows: T[]
  }>
}
export interface Database extends Queryable {
  transaction<T>(fn: (db: Queryable) => Promise<T>): Promise<T>
}

export class LabError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

function fail(status: number, code: string): never {
  throw new LabError(status, code)
}
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex")
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function textValue(value: unknown, max: number): string {
  if (typeof value !== "string" || value.length > max)
    fail(400, "INVALID_INPUT")
  return value as string
}
function credentials(body: Row) {
  const email = textValue(body.email, 120).trim().toLowerCase()
  const password = textValue(body.password, 128)
  // This public training app never needs a real email address or password.
  if (!/^[a-z0-9._+-]+@[a-z0-9.-]+\.test$/.test(email))
    fail(400, "USE_TEST_EMAIL")
  if (password.length < 8) fail(400, "PASSWORD_TOO_SHORT")
  return { email, password }
}
function passwordHash(password: string) {
  const salt = randomBytes(16).toString("hex")
  return salt + ":" + scryptSync(password, salt, 64).toString("hex")
}
function matchesPassword(password: string, stored: string) {
  const [salt, key] = stored.split(":")
  if (!salt || !key || !/^[0-9a-f]{128}$/.test(key)) return false
  return timingSafeEqual(
    scryptSync(password, salt, 64),
    Buffer.from(key, "hex"),
  )
}

export function createLabService(db: Database) {
  async function makeSession(tx: Queryable, userId: string) {
    const token = randomBytes(32).toString("hex")
    await tx.query(
      "INSERT INTO lab_sessions(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '12 hours')",
      [hashToken(token), userId],
    )
    return token
  }

  async function register(body: Row, requireInvite = false) {
    const { email, password } = credentials(body)
    const name = textValue(body.name, 60).trim()
    if (!name) fail(400, "NAME_REQUIRED")
    try {
      return await db.transaction(async (tx) => {
        let accessRole = "LEARNER"
        if (
          requireInvite ||
          (typeof body.inviteCode === "string" && body.inviteCode.trim())
        ) {
          const code =
            typeof body.inviteCode === "string" ? body.inviteCode : ""
          if (!/^[0-9a-f]{64}$/.test(code)) fail(403, "INVITATION_REQUIRED")
          const invited = await tx.query<{ role: string }>(
            "UPDATE qa_invites SET consumed_at=NOW() WHERE code_hash=$1 AND email=$2 AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>NOW() RETURNING role",
            [hashToken(code), email],
          )
          if (!invited.rows.length) fail(403, "INVITATION_REQUIRED")
          accessRole = invited.rows[0].role
        }
        const digest = passwordHash(password)
        const userId = randomUUID()
        const recipientId = randomUUID()
        await tx.query(
          "INSERT INTO users(id,email,password_hash,first_name,last_name) VALUES($1,$2,$3,$4,'Learner'),($5,$6,$7,'Morgan','Demo')",
          [
            userId,
            email,
            digest,
            name,
            recipientId,
            recipientId + "@recipient.test",
            "disabled",
          ],
        )
        await seedBankWorkspace(tx, userId, recipientId)
        if (accessRole !== "LEARNER") {
          await tx.query(
            "INSERT INTO qa_team_roles(user_id,role) VALUES($1,$2)",
            [userId, accessRole],
          )
        }
        return {
          token: await makeSession(tx, userId),
          user: { id: userId, name, email, role: accessRole },
        }
      })
    } catch (error) {
      if ((error as { code?: string }).code === "23505")
        fail(409, "ACCOUNT_ALREADY_EXISTS")
      throw error
    }
  }

  async function authenticate(body: Row, rateLimit = false) {
    const { email, password } = credentials(body)
    if (rateLimit) {
      const known = await db.query(
        "SELECT id FROM users WHERE lower(email)=$1 AND status='ACTIVE' AND EXISTS(SELECT 1 FROM lab_recipients WHERE user_id=users.id)",
        [email],
      )
      if (!known.rows.length) fail(401, "INVALID_CREDENTIALS")
      const attempt = await db.query<{ attempts: number }>(
        "INSERT INTO qa_auth_attempts(email_hash,attempts,window_start) VALUES($1,1,NOW()) ON CONFLICT(email_hash) DO UPDATE SET attempts=CASE WHEN qa_auth_attempts.window_start<NOW()-INTERVAL '15 minutes' THEN 1 ELSE qa_auth_attempts.attempts+1 END,window_start=CASE WHEN qa_auth_attempts.window_start<NOW()-INTERVAL '15 minutes' THEN NOW() ELSE qa_auth_attempts.window_start END RETURNING attempts",
        [hashToken(email)],
      )
      if (attempt.rows[0].attempts > 5) fail(429, "TRY_LATER")
    }
    const result = await db.query<{
      id: string
      first_name: string
      email: string
      password_hash: string
      role: string
    }>(
      "SELECT u.id,u.first_name,u.email,u.password_hash,COALESCE(q.role,'LEARNER') AS role FROM users u LEFT JOIN qa_team_roles q ON q.user_id=u.id WHERE lower(u.email)=$1 AND u.status='ACTIVE' AND EXISTS(SELECT 1 FROM lab_recipients WHERE user_id=u.id)",
      [email],
    )
    const user = result.rows[0]
    if (!user || !matchesPassword(password, user.password_hash))
      fail(401, "INVALID_CREDENTIALS")
    if (rateLimit)
      await db.query("DELETE FROM qa_auth_attempts WHERE email_hash=$1", [
        hashToken(email),
      ])
    return {
      id: user.id,
      name: user.first_name,
      email: user.email,
      role: user.role,
    }
  }
  async function login(body: Row, rateLimit = false) {
    const user = await authenticate(body, rateLimit)
    return { token: await makeSession(db, user.id), user }
  }

  async function session(token: string) {
    if (!/^[0-9a-f]{64}$/.test(token)) fail(401, "UNAUTHENTICATED")
    const { rows } = await db.query<{
      id: string
      name: string
      email: string
      role: string
    }>(
      "SELECT u.id,u.first_name AS name,u.email,COALESCE(q.role,'LEARNER') AS role FROM lab_sessions s JOIN users u ON u.id=s.user_id LEFT JOIN qa_team_roles q ON q.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>NOW() AND u.status='ACTIVE'",
      [hashToken(token)],
    )
    if (!rows[0]) fail(401, "UNAUTHENTICATED")
    return rows[0]
  }
  async function logout(token: string) {
    if (/^[0-9a-f]{64}$/.test(token))
      await db.query("DELETE FROM lab_sessions WHERE token_hash=$1", [
        hashToken(token),
      ])
  }
  async function accounts(userId: string) {
    return db.transaction(async (tx) => {
      await tx.query("SELECT id FROM users WHERE id=$1 FOR SHARE", [userId])
      const { rows } = await tx.query(
        "SELECT id,currency,balance::text,available_balance::text,status FROM accounts WHERE user_id=$1 ORDER BY created_at,id",
        [userId],
      )
      const { rows: recipients } = await tx.query(
        "SELECT a.id,a.currency,u.first_name AS name FROM lab_recipients r JOIN accounts a ON a.id=r.account_id JOIN users u ON u.id=a.user_id WHERE r.user_id=$1",
        [userId],
      )
      return { accounts: rows, recipients }
    })
  }
  async function transactions(userId: string) {
    return (
      await db.query(
        "SELECT t.id,t.account_id,t.type,t.status,t.direction,t.amount::text,t.currency,t.balance_after::text,t.reference,t.description,t.created_at FROM transactions t JOIN accounts a ON a.id=t.account_id WHERE a.user_id=$1 ORDER BY t.created_at DESC,t.id LIMIT 100",
        [userId],
      )
    ).rows
  }
  async function logs(userId: string, requestId = "", action = "") {
    if (requestId && !uuidPattern.test(requestId))
      fail(400, "INVALID_REQUEST_ID")
    if (action && !/^[A-Z_]{1,80}$/.test(action))
      fail(400, "INVALID_LOG_ACTION")
    return (
      await db.query(
        "SELECT id,action,entity_type,entity_id,metadata,created_at FROM audit_log WHERE user_id=$1 AND ($2='' OR metadata->>'requestId'=$2 OR metadata->>'sourceRequestId'=$2) AND ($3='' OR action=$3) ORDER BY created_at DESC,id LIMIT 100",
        [userId, requestId, action],
      )
    ).rows
  }

  async function transfer(userId: string, body: Row, requestId: string) {
    const source = textValue(body.sourceAccountId, 36)
    const destination = textValue(body.destinationAccountId, 36)
    const amount = textValue(body.amount, 18)
    const key = textValue(body.idempotencyKey, 100)
    const description =
      body.description === undefined ? "" : textValue(body.description, 200)
    if (
      !uuidPattern.test(source) ||
      !uuidPattern.test(destination) ||
      source === destination ||
      !key.trim()
    )
      fail(400, "INVALID_TRANSFER")
    if (
      !/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(amount) ||
      !/[1-9]/.test(amount)
    )
      fail(400, "INVALID_AMOUNT")
    const scopedKey = userId + ":" + key
    return db.transaction(async (tx) => {
      // Serializes submissions for this learner, including replay checks.
      await tx.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [userId])
      const prior = await tx.query<{
        id: string
        source_account_id: string
        destination_account_id: string
        amount: string
        currency: string
        status: string
        same_amount: boolean
        description: string
      }>(
        "SELECT id,source_account_id,destination_account_id,amount::text,currency,status,amount=$2::numeric AS same_amount,description FROM transfers WHERE idempotency_key=$1",
        [scopedKey, amount],
      )
      const existing = prior.rows[0]
      if (existing) {
        if (
          existing.source_account_id !== source ||
          existing.destination_account_id !== destination ||
          !existing.same_amount ||
          existing.description !== description
        )
          fail(409, "IDEMPOTENCY_CONFLICT")
        const { same_amount: _same, ...record } = existing
        void _same
        return { ...record, replayed: true }
      }
      const own = await tx.query(
        "SELECT id FROM accounts WHERE id=$1 AND user_id=$2",
        [source, userId],
      )
      const allowed = await tx.query(
        "SELECT account_id FROM lab_recipients WHERE user_id=$1 AND account_id=$2",
        [userId, destination],
      )
      if (!own.rows.length || !allowed.rows.length)
        fail(404, "ACCOUNT_NOT_FOUND")
      const locked = await tx.query<{
        id: string
        currency: string
        status: string
      }>(
        "SELECT id,currency,status FROM accounts WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
        [[source, destination]],
      )
      const sender = locked.rows.find((a) => a.id === source)
      const receiver = locked.rows.find((a) => a.id === destination)
      if (!sender || !receiver) fail(404, "ACCOUNT_NOT_FOUND")
      if (sender.status !== "ACTIVE" || receiver.status !== "ACTIVE")
        fail(409, "ACCOUNT_NOT_ACTIVE")
      if (sender.currency !== receiver.currency || sender.currency !== "EUR")
        fail(400, "CURRENCY_MISMATCH")
      const debit = await tx.query<{ balance: string }>(
        "UPDATE accounts SET balance=balance-$2::numeric,available_balance=available_balance-$2::numeric,updated_at=NOW() WHERE id=$1 AND available_balance>=$2::numeric RETURNING balance::text",
        [source, amount],
      )
      if (!debit.rows.length) fail(409, "INSUFFICIENT_FUNDS")
      const credit = await tx.query<{ balance: string }>(
        "UPDATE accounts SET balance=balance+$2::numeric,available_balance=available_balance+$2::numeric,updated_at=NOW() WHERE id=$1 RETURNING balance::text",
        [destination, amount],
      )
      const id = randomUUID()
      const { rows } = await tx.query(
        "INSERT INTO transfers(id,source_account_id,destination_account_id,amount,currency,status,idempotency_key,description,completed_at) VALUES($1,$2,$3,$4,'EUR','COMPLETED',$5,$6,NOW()) RETURNING id,source_account_id,destination_account_id,amount::text,currency,status,description",
        [id, source, destination, amount, scopedKey, description],
      )
      await tx.query(
        "INSERT INTO transactions(account_id,type,status,direction,amount,currency,balance_after,reference,description,completed_at) VALUES($1,'TRANSFER','COMPLETED','DEBIT',$3,'EUR',$4,$6,$7,NOW()),($2,'TRANSFER','COMPLETED','CREDIT',$3,'EUR',$5,$6,$7,NOW())",
        [
          source,
          destination,
          amount,
          debit.rows[0].balance,
          credit.rows[0].balance,
          id,
          description,
        ],
      )
      await tx.query(
        "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,'TRANSFER_COMPLETED','transfer',$2,$3::jsonb)",
        [userId, id, JSON.stringify({ requestId, amount, currency: "EUR" })],
      )
      await publishBankEvent(tx, userId, "TRANSFER_COMPLETED", id, requestId, {
        amount,
        currency: "EUR",
      })
      return { ...rows[0], replayed: false }
    })
  }
  return {
    register,
    authenticate,
    login,
    session,
    logout,
    accounts,
    transactions,
    logs,
    transfer,
  }
}
