import { randomUUID } from "node:crypto"
import { initialBankBalance, seedBankWorkspace } from "./bank-fixture.ts"
import { LabError, type Database, type Row } from "./lab-service.ts"

export function createBankResetService(db: Database) {
  return async function resetBank(
    userId: string,
    input: Row,
    requestId: string,
  ) {
    const key = input.idempotencyKey
    if (
      input.confirmation !== "RESET_BANK" ||
      typeof key !== "string" ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(key) ||
      Object.keys(input).some(
        (name) => !["confirmation", "idempotencyKey"].includes(name),
      )
    )
      throw new LabError(400, "RESET_CONFIRMATION_REQUIRED")
    return db.transaction(async (tx) => {
      // The same learner row is locked by transfers, payments, FX and card mutations.
      const learner = await tx.query(
        "SELECT id FROM users WHERE id=$1 AND status='ACTIVE' FOR UPDATE",
        [userId],
      )
      if (!learner.rows.length) throw new LabError(401, "UNAUTHENTICATED")
      const prior = await tx.query<{ entity_id: string }>(
        "SELECT entity_id FROM audit_log WHERE user_id=$1 AND action='BANK_RESET' AND metadata->>'idempotencyKey'=$2 LIMIT 1",
        [userId, key],
      )
      if (prior.rows.length)
        return { resetId: prior.rows[0].entity_id, replayed: true }

      const recipient = await tx.query<{
        account_id: string
        recipient_id: string
      }>(
        "SELECT r.account_id,a.user_id AS recipient_id FROM lab_recipients r JOIN accounts a ON a.id=r.account_id JOIN users u ON u.id=a.user_id WHERE r.user_id=$1 AND a.user_id<>$1 AND u.password_hash='disabled' AND u.email=u.id::text||'@recipient.test' AND a.currency='EUR' AND NOT EXISTS(SELECT 1 FROM lab_recipients other WHERE other.user_id=u.id)",
        [userId],
      )
      if (recipient.rows.length !== 1)
        throw new LabError(409, "RESET_FIXTURE_INVALID")
      const { account_id: recipientAccount, recipient_id: recipientId } =
        recipient.rows[0]
      const own = await tx.query<{
        id: string
        currency: string
      }>(
        "SELECT id,currency FROM accounts WHERE user_id=$1 ORDER BY id FOR UPDATE",
        [userId],
      )
      if (!own.rows.some((a) => a.currency === "EUR"))
        throw new LabError(409, "RESET_FIXTURE_INVALID")
      const ownIds = own.rows.map((a) => a.id)
      await tx.query("SELECT id FROM accounts WHERE id=$1 FOR UPDATE", [
        recipientAccount,
      ])
      // No global TRUNCATE or user-supplied target. Unexpected foreign references
      // fail with an FK error and roll the transaction back rather than deleting
      // another learner's records.
      await tx.query("DELETE FROM payments WHERE account_id=ANY($1::uuid[])", [
        ownIds,
      ])
      await tx.query(
        "DELETE FROM cards WHERE user_id=$1 AND account_id=ANY($2::uuid[])",
        [userId, ownIds],
      )
      await tx.query("DELETE FROM lab_exchanges WHERE user_id=$1", [userId])
      await tx.query(
        "DELETE FROM transfers WHERE source_account_id=ANY($1::uuid[]) AND destination_account_id=$2",
        [ownIds, recipientAccount],
      )
      await tx.query(
        "DELETE FROM transactions WHERE account_id=ANY($1::uuid[])",
        [[...ownIds, recipientAccount]],
      )
      await tx.query("DELETE FROM lab_events WHERE user_id=$1", [userId])
      await tx.query(
        "DELETE FROM notifications WHERE user_id=$1 AND type IN ('TRANSACTION','TRANSFER','PAYMENT')",
        [userId],
      )
      await tx.query("DELETE FROM lab_scenarios WHERE user_id=$1", [userId])
      await tx.query("DELETE FROM lab_recipients WHERE user_id=$1", [userId])
      await tx.query(
        "DELETE FROM accounts WHERE (user_id=$1 AND id=ANY($2::uuid[])) OR (user_id=$3 AND id=$4)",
        [userId, ownIds, recipientId, recipientAccount],
      )
      // Rotate account IDs: delayed requests using pre-reset account/card IDs
      // cannot debit the replacement accounts.
      await seedBankWorkspace(tx, userId, recipientId)
      const resetId = randomUUID()
      await tx.query(
        "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,'BANK_RESET','workspace',$2,$3::jsonb)",
        [
          userId,
          resetId,
          JSON.stringify({
            requestId,
            idempotencyKey: key,
            initialBalance: initialBankBalance,
            currency: "EUR",
          }),
        ],
      )
      return { resetId, replayed: false }
    })
  }
}
