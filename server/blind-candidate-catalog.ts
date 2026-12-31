import type { Row } from "./lab-service.ts"

type Observation = {
  path: string
  expected: unknown
  actual: unknown
}
type Defect = {
  id: string
  title: string
  severity: "HIGH" | "MEDIUM"
  steps: Row[]
  observations: Observation[]
}
const t = (amount: string, key = "a"): Row => ({
  operation: "transfer",
  amount,
  idempotencyKey: key,
})
const p = (amount: string, key = "a"): Row => ({
  operation: "payment",
  amount,
  idempotencyKey: key,
})
const x = (amount: string): Row => ({
  operation: "exchange",
  amount,
  idempotencyKey: "a",
})
const h = (page = 1, currency = "ALL", sort = "DESC"): Row => ({
  operation: "history",
  page,
  size: 2,
  currency,
  sort,
})
const event = (outcome = "FAIL"): Row => ({
  operation: "event.consume",
  outcome,
})
const defect = (
  id: string,
  title: string,
  severity: Defect["severity"],
  steps: Row[],
  path: string,
  expected: unknown,
  actual: unknown,
): Defect => ({
  id,
  title,
  severity,
  steps,
  observations: [{ path, expected, actual }],
})

// Server-only answer key for the fixed candidate revision. Each observation is
// verified over HTTP against an independent fresh fixture in the developer suite.
export const blindDefects: Defect[] = [
  defect(
    "BL-01",
    "Zero transfer accepted",
    "HIGH",
    [t("0")],
    "status",
    400,
    201,
  ),
  defect(
    "BL-02",
    "Upper inclusive boundary rejected",
    "MEDIUM",
    [t("500.00")],
    "status",
    201,
    400,
  ),
  defect(
    "BL-03",
    "Transfer above limit accepted",
    "HIGH",
    [t("500.01")],
    "status",
    400,
    201,
  ),
  defect(
    "BL-04",
    "Identical transfer replay debits again",
    "HIGH",
    [t("10"), t("10")],
    "state.balances.EUR",
    "990.00",
    "980.00",
  ),
  defect(
    "BL-05",
    "Changed amount with same key is silently replayed",
    "HIGH",
    [t("10"), t("11")],
    "status",
    409,
    200,
  ),
  defect(
    "BL-06",
    "Recipient credited one cent less",
    "HIGH",
    [t("10.99")],
    "state.balances.recipientEUR",
    "10.99",
    "10.98",
  ),
  defect(
    "BL-07",
    "Credit ledger entry omitted",
    "HIGH",
    [t("25")],
    "state.ledger.length",
    6,
    5,
  ),
  defect(
    "BL-08",
    "Frozen card permits small payment",
    "HIGH",
    [{ operation: "card.state", frozen: true }, p("4.99")],
    "status",
    409,
    201,
  ),
  defect(
    "BL-09",
    "Exact daily limit rejected",
    "MEDIUM",
    [p("100.00")],
    "status",
    201,
    409,
  ),
  defect(
    "BL-10",
    "Small payment bypasses accumulated daily limit",
    "HIGH",
    [p("95", "a"), p("6", "b")],
    "status",
    409,
    201,
  ),
  defect(
    "BL-11",
    "New payment returns replay status",
    "MEDIUM",
    [p("42")],
    "status",
    201,
    200,
  ),
  defect(
    "BL-12",
    "Fee rounded down rather than half up",
    "HIGH",
    [x("0.50")],
    "data.fee",
    "0.01",
    "0.00",
  ),
  defect(
    "BL-13",
    "Incorrect exchange rate",
    "HIGH",
    [x("200")],
    "data.rate",
    "1.10",
    "1.09",
  ),
  defect(
    "BL-14",
    "Small exchange receive amount truncated",
    "HIGH",
    [x("0.05")],
    "data.received",
    "0.06",
    "0.05",
  ),
  defect(
    "BL-15",
    "History descending order reversed",
    "MEDIUM",
    [h()],
    "data.items.0.id",
    "history-4",
    "history-1",
  ),
  defect(
    "BL-16",
    "Second page overlaps first",
    "MEDIUM",
    [h(1), h(2)],
    "overlap",
    false,
    true,
  ),
  defect(
    "BL-17",
    "USD currency filter ignored",
    "MEDIUM",
    [h(1, "USD", "ASC")],
    "data.items.1.currency",
    "USD",
    "EUR",
  ),
  defect(
    "BL-18",
    "Filtered history total is incorrect",
    "MEDIUM",
    [h(1, "EUR")],
    "data.total",
    2,
    4,
  ),
  defect(
    "BL-19",
    "Event dead-lettered one attempt early",
    "HIGH",
    [event(), event()],
    "data.status",
    "RETRY",
    "DEAD",
  ),
  defect(
    "BL-20",
    "Duplicate event creates another notification",
    "HIGH",
    [event("SUCCESS"), event("SUCCESS")],
    "data.notifications",
    1,
    2,
  ),
  defect(
    "BL-21",
    "Redrive leaves attempts unchanged",
    "HIGH",
    [event(), event(), { operation: "event.redrive" }],
    "data.attempts",
    0,
    2,
  ),
  defect(
    "BL-22",
    "Fictional viewer can modify own record",
    "HIGH",
    [
      {
        operation: "demo.update",
        identity: "viewer",
        resource: "own",
        note: "changed",
      },
    ],
    "status",
    403,
    200,
  ),
  defect(
    "BL-23",
    "Fictional other record is exposed",
    "HIGH",
    [{ operation: "demo.read", identity: "viewer", resource: "other" }],
    "status",
    404,
    200,
  ),
  defect(
    "BL-24",
    "Recipient balance loses cents in the summary",
    "MEDIUM",
    [t("12.34")],
    "ui.recipient",
    "12.34",
    "12.00",
  ),
  defect(
    "BL-25",
    "Frozen card still shown as active in the summary",
    "MEDIUM",
    [{ operation: "card.state", frozen: true }],
    "ui.card",
    "Frozen",
    "Active",
  ),
]

// A second revision deliberately fixes some reported discrepancies while leaving
// others for real regression/retest. Never import this manifest from learner UI.
export const correctedInV2 = new Set([
  "BL-01",
  "BL-02",
  "BL-03",
  "BL-04",
  "BL-05",
  "BL-06",
  "BL-07",
  "BL-08",
  "BL-09",
  "BL-10",
  "BL-11",
  "BL-12",
  "BL-14",
  "BL-15",
  "BL-17",
  "BL-20",
  "BL-21",
  "BL-22",
  "BL-24",
])
