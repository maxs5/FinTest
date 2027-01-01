import { randomUUID } from "node:crypto"
import type { Queryable } from "./lab-service.ts"

export const initialBankBalance = "100000.00"

export async function seedBankWorkspace(
  tx: Queryable,
  userId: string,
  recipientId: string,
) {
  const accountId = randomUUID(),
    recipientAccountId = randomUUID()
  await tx.query(
    "INSERT INTO accounts(id,user_id,currency,balance,available_balance) VALUES($1,$2,'EUR',$5,$5),($3,$4,'EUR',0,0)",
    [accountId, userId, recipientAccountId, recipientId, initialBankBalance],
  )
  await tx.query(
    "INSERT INTO lab_recipients(user_id,account_id) VALUES($1,$2)",
    [userId, recipientAccountId],
  )
  await tx.query(
    "INSERT INTO transactions(account_id,type,status,direction,amount,currency,balance_after,description,completed_at) VALUES($1,'DEPOSIT','COMPLETED','CREDIT',$2,'EUR',$2,'Initial synthetic funds',NOW())",
    [accountId, initialBankBalance],
  )
}
