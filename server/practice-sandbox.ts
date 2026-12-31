import type { PracticeTask } from "./practice-catalog.ts"

type State = {
  balance_cents: number
  received_cents: number
}
type Previous = {
  amount: string
  response: Record<string, unknown>
}
type Answer = {
  status: 200 | 201 | 400 | 409
  response: Record<string, unknown>
  state: State
}
const decimal = /^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/
export function cents(value: string) {
  if (!decimal.test(value)) return null
  const [integer, fraction = ""] = value.split(".")
  const result = Number(integer) * 100 + Number(fraction.padEnd(2, "0"))
  return result > 0 ? result : null
}
const format = (n: number) => (n / 100).toFixed(2)

// Intentionally defective release candidate code. This function is invoked
// exclusively by the practice service, never by a banking endpoint.
export function executeCandidate(
  task: PracticeTask,
  state: State,
  amount: string,
  previous?: Previous,
): Answer {
  const value = cents(amount)
  const fail = (status: 400 | 409, error: string): Answer => ({
    status,
    response: {
      error,
      balance: format(state.balance_cents),
      receivedBalance: format(state.received_cents),
    },
    state,
  })
  if (value === null) return fail(400, "INVALID_AMOUNT")
  if (previous && cents(previous.amount) !== value)
    return fail(409, "IDEMPOTENCY_CONFLICT")
  if (previous && task.key === "INC-102")
    return {
      status: 200,
      response: {
        ...previous.response,
        replayed: true,
        balance: format(state.balance_cents),
        receivedBalance: format(state.received_cents),
      },
      state,
    }
  if (value > state.balance_cents) return fail(409, "INSUFFICIENT_FUNDS")
  let received = 0,
    fee = 0
  if (task.key === "INC-102") {
    // Candidate uses truncation instead of the documented half-up fee.
    fee = Math.floor(value / 100)
    received = Math.floor(((value - fee) * 110 + 50) / 100)
  }
  // INC-101 deliberately executes the debit even when the key already exists.
  const next = {
    balance_cents: state.balance_cents - value,
    received_cents: state.received_cents + received,
  }
  return {
    status: previous ? 200 : 201,
    response: {
      amount: format(value),
      fee: format(fee),
      received: format(received),
      balance: format(next.balance_cents),
      receivedBalance: format(next.received_cents),
      replayed: Boolean(previous),
    },
    state: next,
  }
}
