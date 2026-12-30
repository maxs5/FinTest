import { LabError, type Database, type Row } from "./lab-service.ts"

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type EventStatus = "WAITING" | "RETRY" | "DEAD" | "PROCESSED"
type EventRow = {
  id: string
  event_type: string
  source_request_id: string
  operation_id: string
  payload: Row
  status: EventStatus
  attempts: number
  notification_id: string | null
}
const fields =
  "id,event_type,operation_id,source_request_id,payload,status,attempts,last_error,notification_id,created_at,processed_at"

export function createEventService(db: Database) {
  async function overview(userId: string) {
    return db.transaction(async (tx) => {
      await tx.query("SELECT id FROM users WHERE id=$1 FOR SHARE", [userId])
      const events = await tx.query(
        "SELECT " +
          fields +
          " FROM lab_events WHERE user_id=$1 ORDER BY created_at DESC,id LIMIT 100",
        [userId],
      )
      const counts = await tx.query(
        "SELECT status,count(*)::int AS count FROM lab_events WHERE user_id=$1 GROUP BY status",
        [userId],
      )
      const attempts = await tx.query(
        "SELECT event_id,action,mode,result_status,result_attempts,request_id,created_at FROM lab_event_attempts WHERE user_id=$1 ORDER BY created_at DESC,request_id LIMIT 100",
        [userId],
      )
      const notifications = await tx.query(
        "SELECT n.id,n.title,n.message,n.created_at,e.id AS event_id FROM notifications n JOIN lab_events e ON e.notification_id=n.id AND n.user_id=e.user_id WHERE e.user_id=$1 ORDER BY n.created_at DESC,n.id LIMIT 100",
        [userId],
      )
      return {
        events: events.rows,
        counts: counts.rows,
        attempts: attempts.rows,
        notifications: notifications.rows,
      }
    })
  }
  async function act(userId: string, input: Row, requestId: string) {
    const id = input.eventId,
      key = input.idempotencyKey,
      action = input.action,
      mode = input.mode
    if (
      typeof id !== "string" ||
      !uuid.test(id) ||
      typeof key !== "string" ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(key) ||
      !(
        (action === "PROCESS" &&
          (mode === "SUCCESS" || mode === "SIMULATE_FAILURE")) ||
        (action === "REQUEUE" && mode === "NONE")
      ) ||
      Object.keys(input).some(
        (k) => !["eventId", "idempotencyKey", "action", "mode"].includes(k),
      )
    )
      throw new LabError(400, "INVALID_EVENT_ACTION")
    return db.transaction(async (tx) => {
      // Serialize with reset and bank writes for this learner, never another learner.
      const learner = await tx.query(
        "SELECT id FROM users WHERE id=$1 AND status='ACTIVE' FOR UPDATE",
        [userId],
      )
      if (!learner.rows.length) throw new LabError(401, "UNAUTHENTICATED")
      const { rows } = await tx.query<EventRow>(
        "SELECT " +
          fields +
          " FROM lab_events WHERE id=$1 AND user_id=$2 FOR UPDATE",
        [id, userId],
      )
      if (!rows.length) throw new LabError(404, "EVENT_NOT_FOUND")
      const event = rows[0]
      const { rows: prior } = await tx.query<{
        action: string
        mode: string
        result_status: EventStatus
        result_attempts: number
        request_id: string
      }>(
        "SELECT action,mode,result_status,result_attempts,request_id FROM lab_event_attempts WHERE event_id=$1 AND user_id=$2 AND idempotency_key=$3",
        [id, userId, key],
      )
      if (prior.length) {
        const old = prior[0]
        if (old.action !== action || old.mode !== mode)
          throw new LabError(409, "IDEMPOTENCY_CONFLICT")
        return {
          eventId: id,
          status: old.result_status,
          attempts: old.result_attempts,
          originalRequestId: old.request_id,
          replayed: true,
        }
      }
      let status: EventStatus = event.status,
        attempts = event.attempts
      if (action === "REQUEUE") {
        if (event.status !== "DEAD") throw new LabError(409, "EVENT_NOT_DEAD")
        status = "WAITING"
        attempts = 0
        await tx.query(
          "UPDATE lab_events SET status='WAITING',attempts=0,last_error=NULL WHERE id=$1 AND user_id=$2",
          [id, userId],
        )
      } else if (event.status === "DEAD") {
        throw new LabError(409, "EVENT_DEAD_LETTER")
      } else if (event.status === "PROCESSED") {
        // A new delivery command is harmless after completion.
        return { eventId: id, status, attempts, replayed: true }
      } else {
        attempts += 1
        if (mode === "SIMULATE_FAILURE") {
          status = attempts === 3 ? "DEAD" : "RETRY"
          await tx.query(
            "UPDATE lab_events SET status=$3,attempts=$4,last_error='SIMULATED_CONSUMER_FAILURE' WHERE id=$1 AND user_id=$2",
            [id, userId, status, attempts],
          )
        } else {
          status = "PROCESSED"
          const type =
            event.event_type === "TRANSFER_COMPLETED"
              ? "TRANSFER"
              : event.event_type === "PAYMENT_COMPLETED"
                ? "PAYMENT"
                : "TRANSACTION"
          const { rows: notices } = await tx.query<{ id: string }>(
            "INSERT INTO notifications(user_id,type,title,message) VALUES($1,$2,$3,$4) RETURNING id",
            [
              userId,
              type,
              event.event_type.replace(/_/g, " "),
              "Synthetic operation " + event.operation_id + " processed.",
            ],
          )
          await tx.query(
            "UPDATE lab_events SET status='PROCESSED',attempts=$3,last_error=NULL,notification_id=$4,processed_at=NOW() WHERE id=$1 AND user_id=$2",
            [id, userId, attempts, notices[0].id],
          )
        }
      }
      await tx.query(
        "INSERT INTO lab_event_attempts(event_id,user_id,idempotency_key,action,mode,result_status,result_attempts,request_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
        [id, userId, key, action, mode, status, attempts, requestId],
      )
      await tx.query(
        "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,'event',$3,$4::jsonb)",
        [
          userId,
          action === "REQUEUE" ? "EVENT_REQUEUED" : "EVENT_" + status,
          id,
          JSON.stringify({
            requestId,
            sourceRequestId: event.source_request_id,
            operationId: event.operation_id,
            attempts,
            mode,
          }),
        ],
      )
      return { eventId: id, status, attempts, replayed: false }
    })
  }
  return { overview, act }
}
