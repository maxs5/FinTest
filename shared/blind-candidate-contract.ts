// Learner-facing specifications, not the defect manifest. All data are fictional.
export const candidateOperations = [
  {
    label: "Transfer",
    input: {
      operation: "transfer",
      amount: "12.34",
      idempotencyKey: "transfer-1",
    },
  },
  { label: "Card state", input: { operation: "card.state", frozen: false } },
  {
    label: "Payment",
    input: {
      operation: "payment",
      amount: "12.34",
      idempotencyKey: "payment-1",
    },
  },
  {
    label: "Exchange",
    input: {
      operation: "exchange",
      amount: "12.34",
      idempotencyKey: "exchange-1",
    },
  },
  {
    label: "History",
    input: {
      operation: "history",
      page: 1,
      size: 2,
      currency: "ALL",
      sort: "DESC",
    },
  },
  {
    label: "Consume event",
    input: { operation: "event.consume", outcome: "SUCCESS" },
  },
  { label: "Redrive event", input: { operation: "event.redrive" } },
  {
    label: "Read demo record",
    input: { operation: "demo.read", identity: "editor", resource: "own" },
  },
  {
    label: "Update demo record",
    input: {
      operation: "demo.update",
      identity: "editor",
      resource: "own",
      note: "Updated demo",
    },
  },
] as const
export const candidateRequirements = [
  {
    title: "Transfers",
    rules:
      "EUR amount > 0, at most 500.00, two decimal places. New valid request: 201; identical key and amount: 200 without another movement; changed amount with same key: 409. Accepted transfers debit and credit the same amount and create two ledger entries. Insufficient funds: 409.",
  },
  {
    title: "Cards and payments",
    rules:
      "Frozen cards reject all payments. Daily limit is 100.00 EUR inclusive, accumulated across all payments; rejected requests must not change state. New accepted payment: 201, one debit and ledger entry; same key and amount: 200 without another debit. Invalid amount: 400; eligibility failures: 409.",
  },
  {
    title: "Exchange",
    rules:
      "Rate EUR→USD 1.10, fee 1% rounded half up to cents. Received amount = (amount − rounded fee) × rate, rounded half up to cents. Valid positive amount debits precisely; 201 on creation, identical replay 200 without new movements. Insufficient funds: 409.",
  },
  {
    title: "History",
    rules:
      "History returns ledger entries in chronological order ASC (oldest first) or DESC (newest first), filtered by currency ALL/EUR/USD. Pages start at 1, size 1–20, no duplicates between pages. Total is the count after filtering, before pagination.",
  },
  {
    title: "Async events",
    rules:
      "The fixture starts WAITING. Failed attempts enter RETRY until the third failure (DEAD). Success enters PROCESSED and creates exactly one notification. Repeated success is idempotent. Redrive from DEAD restores WAITING and resets attempts to zero.",
  },
  {
    title: "Demo permissions",
    rules:
      "The fixed fictional editor can read/update its own demo record. The fictional viewer may read but never update (403). The other fixture record is inaccessible (404). These identities are not actual users; actual platform authorization always remains enforced.",
  },
] as const
