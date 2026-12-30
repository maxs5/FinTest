import { publishBankEvent } from "./event-outbox.ts"
import { randomInt, randomUUID } from "node:crypto"
import {
  LabError,
  type Database,
  type Queryable,
  type Row,
} from "./lab-service.ts"

const fail = (status: number, code: string): never => {
  throw new LabError(status, code)
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function id(value: unknown): string {
  if (typeof value !== "string" || !uuid.test(value))
    return fail(400, "INVALID_ID")
  return value
}
function amount(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(value) ||
    !/[1-9]/.test(value)
  )
    return fail(400, "INVALID_AMOUNT")
  return value
}
function nonblank(value: unknown, limit: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > limit)
    return fail(400, "INVALID_INPUT")
  return value.trim()
}
const cardFields =
  "id,account_id,last4,status,currency,spending_limit::text,CASE WHEN spending_day=(NOW() AT TIME ZONE 'UTC')::date THEN daily_spent::text ELSE '0.00000000' END AS daily_spent"
const paymentFields =
  "id,account_id,card_id,merchant_name,amount::text,currency,status,created_at"
const exchangeFields =
  "id,source_account_id,destination_account_id,amount::text,received::text,fee::text,rate::text,created_at"
async function lockUser(tx: Queryable, user: string) {
  await tx.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [user])
}
async function audit(
  tx: Queryable,
  user: string,
  action: string,
  entity: string,
  entityId: string,
  metadata: Row,
) {
  await tx.query(
    "INSERT INTO audit_log(user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5::jsonb)",
    [user, action, entity, entityId, JSON.stringify(metadata)],
  )
}
async function debit(tx: Queryable, account: string, value: string) {
  const { rows } = await tx.query<{ balance: string }>(
    "UPDATE accounts SET balance=balance-$2::numeric,available_balance=available_balance-$2::numeric,updated_at=NOW() WHERE id=$1 AND status='ACTIVE' AND available_balance >= $2::numeric RETURNING balance::text",
    [account, value],
  )
  if (!rows.length) fail(409, "INSUFFICIENT_FUNDS_OR_INACTIVE")
  return rows[0].balance
}
async function ledger(
  tx: Queryable,
  account: string,
  type: string,
  direction: string,
  value: string,
  currency: string,
  balance: string,
  reference: string,
  description: string,
) {
  await tx.query(
    "INSERT INTO transactions(account_id,type,status,direction,amount,currency,balance_after,reference,description,completed_at) VALUES($1,$2,'COMPLETED',$3,$4,$5,$6,$7,$8,NOW())",
    [
      account,
      type,
      direction,
      value,
      currency,
      balance,
      reference,
      description,
    ],
  )
}

export function createPaymentService(db: Database) {
  async function cards(user: string) {
    return (
      await db.query(
        "SELECT " +
          cardFields +
          " FROM cards WHERE user_id=$1 ORDER BY created_at,id",
        [user],
      )
    ).rows
  }
  async function card(user: string, body: Row, requestId: string) {
    return db.transaction(async (tx) => {
      await lockUser(tx, user)
      if (body.action === "create") {
        const account = id(body.accountId),
          limit = amount(body.limit)
        const { rows: accounts } = await tx.query<{
          currency: string
          status: string
        }>(
          "SELECT currency,status FROM accounts WHERE id=$1 AND user_id=$2 FOR UPDATE",
          [account, user],
        )
        if (!accounts.length) fail(404, "ACCOUNT_NOT_FOUND")
        if (accounts[0].status !== "ACTIVE") fail(409, "ACCOUNT_NOT_ACTIVE")
        const { rows: counts } = await tx.query<{ n: number }>(
          "SELECT count(*)::int n FROM cards WHERE user_id=$1",
          [user],
        )
        if (counts[0].n >= 5) fail(409, "CARD_LIMIT_REACHED")
        const { rows } = await tx.query(
          "INSERT INTO cards(user_id,account_id,last4,spending_limit,currency) VALUES($1,$2,$3,$4,$5) RETURNING " +
            cardFields,
          [
            user,
            account,
            String(randomInt(0, 10000)).padStart(4, "0"),
            limit,
            accounts[0].currency,
          ],
        )
        await audit(tx, user, "CARD_CREATED", "card", String(rows[0].id), {
          requestId,
          accountId: account,
        })
        return rows[0]
      }
      const cardId = id(body.cardId)
      const { rows: existing } = await tx.query<{ status: string }>(
        "SELECT status FROM cards WHERE id=$1 AND user_id=$2 FOR UPDATE",
        [cardId, user],
      )
      if (!existing.length) fail(404, "CARD_NOT_FOUND")
      if (existing[0].status === "CLOSED") fail(409, "CARD_CLOSED")
      let changes: string, value: string
      if (body.action === "freeze" || body.action === "unfreeze") {
        changes = "status=$3"
        value = body.action === "freeze" ? "FROZEN" : "ACTIVE"
      } else if (body.action === "limit") {
        changes = "spending_limit=$3::numeric"
        value = amount(body.limit)
      } else return fail(400, "INVALID_ACTION")
      const { rows } = await tx.query(
        "UPDATE cards SET " +
          changes +
          ",updated_at=NOW() WHERE id=$1 AND user_id=$2 RETURNING " +
          cardFields,
        [cardId, user, value],
      )
      await audit(tx, user, "CARD_UPDATED", "card", cardId, {
        requestId,
        action: body.action,
        value,
      })
      return rows[0]
    })
  }
  async function payments(user: string) {
    return (
      await db.query(
        "SELECT " +
          paymentFields
            .split(",")
            .map((x) => "p." + x)
            .join(",") +
          " FROM payments p JOIN accounts a ON a.id=p.account_id WHERE a.user_id=$1 ORDER BY p.created_at DESC,p.id LIMIT 100",
        [user],
      )
    ).rows
  }
  async function payment(
    user: string,
    body: Row,
    requestId: string,
    faults: boolean,
  ) {
    const cardId = id(body.cardId),
      merchant = nonblank(body.merchant, 100),
      value = amount(body.amount),
      key = nonblank(body.idempotencyKey, 100)
    const result = await db.transaction(async (tx) => {
      await lockUser(tx, user)
      const scoped = user + ":" + key
      const { rows: existing } = await tx.query(
        "SELECT " +
          paymentFields +
          ",amount=$2::numeric AS same_amount FROM payments WHERE idempotency_key=$1",
        [scoped, value],
      )
      if (existing.length) {
        const prior = existing[0]
        if (
          prior.card_id !== cardId ||
          prior.merchant_name !== merchant ||
          !prior.same_amount
        )
          fail(409, "IDEMPOTENCY_CONFLICT")
        const { same_amount: _same, ...record } = prior
        void _same
        return { ...record, replayed: true, lostResponse: false }
      }
      const { rows: cards } = await tx.query<{
        account_id: string
        status: string
        currency: string
      }>(
        "SELECT account_id,status,currency FROM cards WHERE id=$1 AND user_id=$2 FOR UPDATE",
        [cardId, user],
      )
      if (!cards.length) fail(404, "CARD_NOT_FOUND")
      const c = cards[0]
      if (c.status !== "ACTIVE") fail(409, "CARD_NOT_ACTIVE")
      const limit = await tx.query(
        "UPDATE cards SET daily_spent=CASE WHEN spending_day=(NOW() AT TIME ZONE 'UTC')::date THEN daily_spent ELSE 0 END+$2::numeric,spending_day=(NOW() AT TIME ZONE 'UTC')::date,updated_at=NOW() WHERE id=$1 AND (spending_limit IS NULL OR (CASE WHEN spending_day=(NOW() AT TIME ZONE 'UTC')::date THEN daily_spent ELSE 0 END)+$2::numeric<=spending_limit) RETURNING id",
        [cardId, value],
      )
      if (!limit.rows.length) fail(409, "DAILY_LIMIT_EXCEEDED")
      const balance = await debit(tx, c.account_id, value)
      const paymentId = randomUUID()
      const { rows } = await tx.query(
        "INSERT INTO payments(id,account_id,card_id,merchant_name,amount,currency,status,idempotency_key,completed_at) VALUES($1,$2,$3,$4,$5,$6,'COMPLETED',$7,NOW()) RETURNING " +
          paymentFields,
        [paymentId, c.account_id, cardId, merchant, value, c.currency, scoped],
      )
      await ledger(
        tx,
        c.account_id,
        "PAYMENT",
        "DEBIT",
        value,
        c.currency,
        balance,
        paymentId,
        merchant,
      )
      const lostResponse =
        faults &&
        Boolean(
          (
            await tx.query(
              "UPDATE lab_scenarios SET mode='NONE',updated_at=NOW() WHERE user_id=$1 AND mode='PAYMENT_RESPONSE_LOST' RETURNING user_id",
              [user],
            )
          ).rows.length,
        )
      await audit(tx, user, "PAYMENT_COMPLETED", "payment", paymentId, {
        requestId,
        amount: value,
        currency: c.currency,
        simulatedResponseLoss: lostResponse,
      })
      await publishBankEvent(
        tx,
        user,
        "PAYMENT_COMPLETED",
        paymentId,
        requestId,
        { amount: value, currency: c.currency },
      )
      return { ...rows[0], replayed: false, lostResponse }
    })
    const { lostResponse, ...publicResult } = result
    if (lostResponse) fail(503, "SIMULATED_RESPONSE_LOST")
    return publicResult
  }
  async function exchangeQuote() {
    const { rows } = await db.query(
      "SELECT base_currency,quote_currency,rate::text,fee_rate::text FROM exchange_rates WHERE base_currency='EUR' AND quote_currency='USD' AND effective_at<=NOW() ORDER BY effective_at DESC,id LIMIT 1",
    )
    if (!rows.length) fail(503, "QUOTE_UNAVAILABLE")
    return rows[0]
  }
  async function exchanges(user: string) {
    return {
      quote: await exchangeQuote(),
      history: (
        await db.query(
          "SELECT " +
            exchangeFields +
            " FROM lab_exchanges WHERE user_id=$1 ORDER BY created_at DESC,id LIMIT 100",
          [user],
        )
      ).rows,
    }
  }
  async function exchange(user: string, body: Row, requestId: string) {
    const source = id(body.sourceAccountId),
      value = amount(body.amount),
      key = nonblank(body.idempotencyKey, 100)
    return db.transaction(async (tx) => {
      await lockUser(tx, user)
      const { rows: prior } = await tx.query(
        "SELECT " +
          exchangeFields +
          ",amount=$3::numeric AS same_amount FROM lab_exchanges WHERE user_id=$1 AND idempotency_key=$2",
        [user, key, value],
      )
      if (prior.length) {
        if (prior[0].source_account_id !== source || !prior[0].same_amount)
          fail(409, "IDEMPOTENCY_CONFLICT")
        const { same_amount: _same, ...row } = prior[0]
        void _same
        return { ...row, replayed: true }
      }
      const { rows: src } = await tx.query<{
        currency: string
        status: string
      }>(
        "SELECT currency,status FROM accounts WHERE id=$1 AND user_id=$2 FOR UPDATE",
        [source, user],
      )
      if (!src.length) fail(404, "ACCOUNT_NOT_FOUND")
      if (src[0].currency !== "EUR") fail(400, "CURRENCY_MISMATCH")
      if (src[0].status !== "ACTIVE") fail(409, "ACCOUNT_NOT_ACTIVE")
      const { rows: quotes } = await tx.query<{
        fee: string
        received: string
        rate: string
      }>(
        "SELECT round($1::numeric*fee_rate,2)::text AS fee,round(($1::numeric-round($1::numeric*fee_rate,2))*rate,2)::text AS received,rate::text FROM exchange_rates WHERE base_currency='EUR' AND quote_currency='USD' AND effective_at<=NOW() ORDER BY effective_at DESC,id LIMIT 1",
        [value],
      )
      if (!quotes.length) fail(503, "QUOTE_UNAVAILABLE")
      const quote = quotes[0]
      if (Number(quote.received) <= 0 || Number(quote.fee) >= Number(value))
        fail(400, "AMOUNT_TOO_SMALL")
      await tx.query(
        "INSERT INTO accounts(user_id,currency,balance,available_balance) VALUES($1,'USD',0,0) ON CONFLICT(user_id,currency) DO NOTHING",
        [user],
      )
      const { rows: dest } = await tx.query<{
        id: string
        status: string
      }>(
        "SELECT id,status FROM accounts WHERE user_id=$1 AND currency='USD' FOR UPDATE",
        [user],
      )
      if (dest[0].status !== "ACTIVE") fail(409, "ACCOUNT_NOT_ACTIVE")
      const destination = dest[0].id
      const sourceBalance = await debit(tx, source, value)
      const { rows: credit } = await tx.query<{ balance: string }>(
        "UPDATE accounts SET balance=balance+$2::numeric,available_balance=available_balance+$2::numeric,updated_at=NOW() WHERE id=$1 RETURNING balance::text",
        [destination, quote.received],
      )
      const exchangeId = randomUUID()
      const { rows } = await tx.query(
        "INSERT INTO lab_exchanges(id,user_id,source_account_id,destination_account_id,amount,received,fee,rate,idempotency_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING " +
          exchangeFields,
        [
          exchangeId,
          user,
          source,
          destination,
          value,
          quote.received,
          quote.fee,
          quote.rate,
          key,
        ],
      )
      await ledger(
        tx,
        source,
        "EXCHANGE",
        "DEBIT",
        value,
        "EUR",
        sourceBalance,
        exchangeId,
        "EUR to USD, fee included",
      )
      await ledger(
        tx,
        destination,
        "EXCHANGE",
        "CREDIT",
        quote.received,
        "USD",
        credit[0].balance,
        exchangeId,
        "EUR to USD",
      )
      await audit(tx, user, "EXCHANGE_COMPLETED", "exchange", exchangeId, {
        requestId,
        amount: value,
        ...quote,
      })
      await publishBankEvent(
        tx,
        user,
        "EXCHANGE_COMPLETED",
        exchangeId,
        requestId,
        {
          amount: value,
          currency: "EUR",
          received: quote.received,
          quoteCurrency: "USD",
          fee: quote.fee,
        },
      )
      return { ...rows[0], replayed: false }
    })
  }
  async function scenario(user: string, mode?: unknown) {
    if (mode !== undefined) {
      if (mode !== "NONE" && mode !== "PAYMENT_RESPONSE_LOST")
        fail(400, "INVALID_SCENARIO")
      await db.transaction(async (tx) => {
        await lockUser(tx, user)
        await tx.query(
          "INSERT INTO lab_scenarios(user_id,mode) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET mode=EXCLUDED.mode,updated_at=NOW()",
          [user, mode],
        )
      })
    }
    const { rows } = await db.query(
      "SELECT mode FROM lab_scenarios WHERE user_id=$1",
      [user],
    )
    return {
      mode: rows[0]?.mode ?? "NONE",
      available: ["NONE", "PAYMENT_RESPONSE_LOST"],
    }
  }
  return { cards, card, payments, payment, exchanges, exchange, scenario }
}
