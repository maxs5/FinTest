import type { Queryable, Row } from "./lab-service.ts"

type EventType = "TRANSFER_COMPLETED" | "PAYMENT_COMPLETED" | "EXCHANGE_COMPLETED"

// Must be called inside the same transaction that commits the bank operation.
export async function publishBankEvent(
  tx: Queryable,
  userId: string,
  eventType: EventType,
  operationId: string,
  requestId: string,
  payload: Row,
) {
  await tx.query(
    "INSERT INTO lab_events(user_id,event_type,operation_id,source_request_id,payload) VALUES($1,$2,$3,$4,$5::jsonb)",
    [userId, eventType, operationId, requestId, JSON.stringify(payload)],
  )
}
