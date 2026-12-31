import { LabError, type Row } from "./lab-service.ts"
import { type CandidateRevision } from "../shared/candidate-revisions.ts"

type Entry = {
  id: string
  currency: "EUR" | "USD"
  direction: "DEBIT" | "CREDIT"
  amount: number
  reference: string
}
type Event = {
  status: "WAITING" | "RETRY" | "DEAD" | "PROCESSED"
  attempts: number
  notifications: number
}
export type CandidateState = {
  eur: number
  recipient: number
  usd: number
  frozen: boolean
  spent: number
  entries: Entry[]
  keys: Record<string, {
    amount: number
    id: string
  }>
  event: Event
  note: string
}
type Answer = {
  status: number
  data: Row
}
const money = (x: number) => (x / 100).toFixed(2)
export function initialCandidate(): CandidateState {
  return {
    eur: 100000,
    recipient: 0,
    usd: 0,
    frozen: false,
    spent: 0,
    entries: [
      {
        id: "history-1",
        currency: "EUR",
        direction: "CREDIT",
        amount: 2000,
        reference: "opening",
      },
      {
        id: "history-2",
        currency: "USD",
        direction: "CREDIT",
        amount: 1000,
        reference: "opening",
      },
      {
        id: "history-3",
        currency: "EUR",
        direction: "DEBIT",
        amount: 500,
        reference: "historic-payment",
      },
      {
        id: "history-4",
        currency: "USD",
        direction: "DEBIT",
        amount: 200,
        reference: "historic-payment",
      },
    ],
    keys: {},
    event: { status: "WAITING", attempts: 0, notifications: 0 },
    note: "Demo record",
  }
}
function fail(status: number, error: string): Answer {
  return { status, data: { error } }
}
const success = (status: number, data: Row): Answer => ({ status, data })
function strict(input: Row, allowed: string[]) {
  if (
    Object.keys(input).some((k) => !allowed.includes(k)) ||
    Object.values(input).some(
      (v) =>
        !["string", "number", "boolean"].includes(typeof v) ||
        (typeof v === "string" && v.length > 120),
    )
  )
    throw new LabError(400, "INVALID_CANDIDATE_INPUT")
}
function amount(input: unknown): number | null {
  if (
    typeof input !== "string" ||
    !/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(input)
  )
    return null
  const [whole, fraction = ""] = input.split(".")
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"))
}
function keyValue(input: unknown) {
  if (typeof input !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(input))
    throw new LabError(400, "INVALID_CANDIDATE_KEY")
  return input
}
function ledger(
  state: CandidateState,
  id: string,
  currency: Entry["currency"],
  direction: Entry["direction"],
  value: number,
) {
  state.entries.push({
    id: id + "-" + state.entries.length,
    currency,
    direction,
    amount: value,
    reference: id,
  })
}

export function publicCandidate(state: CandidateState) {
  return {
    balances: {
      EUR: money(state.eur),
      recipientEUR: money(state.recipient),
      USD: money(state.usd),
    },
    card: {
      frozen: state.frozen,
      dailySpent: money(state.spent),
      limit: "100.00",
    },
    ledger: state.entries.map((e) => ({ ...e, amount: money(e.amount) })),
    event: { ...state.event },
    demoNote: state.note,
  }
}

// Deliberately faulty, deterministic implementation confined to the synthetic candidate.
// No real user IDs, payment networks, production code paths, database access or credentials.
export function executeBlindCandidate(
  state: CandidateState,
  input: Row,
  id: string,
  revision: CandidateRevision = "candidate-v1",
): Answer {
  const newer = revision === "candidate-v2"
  const op = input.operation
  if (op === "reset") {
    strict(input, ["operation"])
    Object.assign(state, initialCandidate())
    return success(200, { reset: true })
  }
  if (op === "transfer" || op === "payment" || op === "exchange") {
    strict(input, ["operation", "amount", "idempotencyKey"])
    const value = amount(input.amount),
      key = op + ":" + keyValue(input.idempotencyKey)
    if (value === null || (value === 0 && (newer || op !== "transfer")))
      return fail(400, "INVALID_AMOUNT")
    const previous = Object.prototype.hasOwnProperty.call(state.keys, key)
      ? state.keys[key]
      : undefined
    if (previous && previous.amount !== value && (newer || op !== "transfer"))
      return fail(409, "IDEMPOTENCY_CONFLICT")
    if (previous && (newer || op !== "transfer" || previous.amount !== value))
      return success(200, {
        id: previous.id,
        replayed: true,
        amount: money(previous.amount),
      })
    if (
      op === "transfer" &&
      (newer ? value > 50000 : value === 50000 || value > 60000)
    )
      return fail(400, "AMOUNT_LIMIT")
    if (value > state.eur) return fail(409, "INSUFFICIENT_FUNDS")
    if (op === "payment") {
      if (state.frozen && (newer || value >= 500))
        return fail(409, "CARD_FROZEN")
      if (
        newer
          ? state.spent + value > 10000
          : value >= 1000
            ? state.spent + value >= 10000
            : value > 10000
      )
        return fail(409, "DAILY_LIMIT")
      state.spent += value
    }
    state.eur -= value
    ledger(state, id, "EUR", "DEBIT", value)
    let details: Row = {}
    if (op === "transfer") {
      const credit = !newer && value % 100 === 99 ? value - 1 : value
      state.recipient += credit
      if (newer || value !== 2500) ledger(state, id, "EUR", "CREDIT", credit)
      details = { credited: money(credit) }
    } else if (op === "exchange") {
      const fee = Math.floor((value + (newer ? 50 : 0)) / 100)
      const rate = value >= 20000 ? 109 : 110
      const receive =
        !newer && value < 100
          ? Math.floor(((value - fee) * rate) / 100)
          : Math.floor(((value - fee) * rate + 50) / 100)
      state.usd += receive
      ledger(state, id, "USD", "CREDIT", receive)
      details = {
        fee: money(fee),
        rate: (rate / 100).toFixed(2),
        received: money(receive),
      }
    }
    state.keys[key] = { amount: value, id }
    return success(
      previous || (!newer && op === "payment" && value === 4200) ? 200 : 201,
      { id, amount: money(value), replayed: Boolean(previous), ...details },
    )
  }
  if (op === "card.state") {
    strict(input, ["operation", "frozen"])
    if (typeof input.frozen !== "boolean")
      return fail(400, "INVALID_CARD_STATE")
    state.frozen = input.frozen
    return success(200, { frozen: state.frozen })
  }
  if (op === "history") {
    strict(input, ["operation", "page", "size", "currency", "sort"])
    const { page, size, currency, sort } = input
    if (
      typeof page !== "number" ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100 ||
      typeof size !== "number" ||
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > 20 ||
      typeof currency !== "string" ||
      !["ALL", "EUR", "USD"].includes(currency) ||
      typeof sort !== "string" ||
      !["ASC", "DESC"].includes(sort)
    )
      return fail(400, "INVALID_HISTORY_QUERY")
    const filtered = state.entries.filter(
      (e) =>
        currency === "ALL" ||
        (!newer && currency === "USD") ||
        e.currency === currency,
    )
    const ordered =
      sort === (newer ? "DESC" : "ASC") ? filtered.slice().reverse() : filtered
    const start = page === 1 ? 0 : (page - 1) * size - 1
    return success(200, {
      items: ordered
        .slice(start, start + size)
        .map((e) => ({ ...e, amount: money(e.amount) })),
      page,
      size,
      total: state.entries.length,
    })
  }
  if (op === "event.consume") {
    strict(input, ["operation", "outcome"])
    if (input.outcome !== "SUCCESS" && input.outcome !== "FAIL")
      return fail(400, "INVALID_OUTCOME")
    const event = state.event
    if (event.status === "DEAD") return fail(409, "EVENT_DEAD")
    if (event.status === "PROCESSED") {
      if (!newer && input.outcome === "SUCCESS") event.notifications += 1
      return success(200, { ...event })
    }
    event.attempts += 1
    if (input.outcome === "SUCCESS") {
      event.status = "PROCESSED"
      event.notifications += 1
    } else event.status = event.attempts >= 2 ? "DEAD" : "RETRY"
    return success(200, { ...event })
  }
  if (op === "event.redrive") {
    strict(input, ["operation"])
    if (state.event.status !== "DEAD") return fail(409, "EVENT_NOT_DEAD")
    state.event.status = "WAITING"
    if (newer) state.event.attempts = 0
    return success(200, { ...state.event })
  }
  if (op === "demo.read" || op === "demo.update") {
    strict(
      input,
      op === "demo.read"
        ? ["operation", "identity", "resource"]
        : ["operation", "identity", "resource", "note"],
    )
    if (
      typeof input.identity !== "string" ||
      !["editor", "viewer"].includes(input.identity) ||
      typeof input.resource !== "string" ||
      !["own", "other"].includes(input.resource)
    )
      return fail(400, "INVALID_DEMO_RESOURCE")
    // Only fixed synthetic identities inside the caller's own candidate; no real ACL is weakened.
    if (input.resource === "other")
      return op === "demo.read"
        ? success(200, { resource: "other", note: "Synthetic other record" })
        : fail(404, "NOT_FOUND")
    if (op === "demo.update") {
      if (newer && input.identity === "viewer") return fail(403, "FORBIDDEN")
      if (
        typeof input.note !== "string" ||
        input.note.length < 1 ||
        input.note.length > 100
      )
        return fail(400, "INVALID_NOTE")
      state.note = input.note
    }
    return success(200, { resource: "own", note: state.note })
  }
  throw new LabError(400, "INVALID_CANDIDATE_OPERATION")
}
