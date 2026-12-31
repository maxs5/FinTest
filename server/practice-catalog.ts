export const practiceTasks = [
  {
    key: "BANK-101",
    title: "Transfer validation and ledger",
    area: "Banking",
    level: "Foundation",
    mode: "BANK",
    objective:
      "Verify a EUR transfer, amount boundaries, insufficient funds, replay and consistent transaction history.",
    contract: [
      "Valid transfer: 201, exact debit and credit, two ledger entries.",
      "Zero, negative or >2 decimal places: 400; insufficient funds: 409; no balance change.",
      "Identical idempotency key: 200 without another debit; changed payload: 409.",
    ],
    page: "transfer",
    deliverable:
      "Record a manual result with request ID and expected/actual balances; link a defect if found.",
  },
  {
    key: "BANK-102",
    title: "Payment rules and card states",
    area: "Banking",
    level: "Intermediate",
    mode: "BANK",
    objective:
      "Test payment eligibility, daily limit, freeze and unfreeze transitions.",
    contract: [
      "Frozen card rejects payment; unfreeze restores eligibility.",
      "Total daily spend cannot exceed card limit; a rejected payment does not debit the account.",
      "An accepted payment is reflected in the transactions and logs.",
    ],
    page: "cards",
    deliverable:
      "Create a state-transition or boundary case and record the actual result.",
  },
  {
    key: "BANK-103",
    title: "Exchange and precision",
    area: "Banking",
    level: "Intermediate",
    mode: "BANK",
    objective:
      "Compare API amounts, UI and ledger using currency precision and fixed exchange rules.",
    contract: [
      "EUR→USD rate 1.10; fee = round(amount × 1%, 2).",
      "USD credit = round((amount − fee) × 1.10, 2).",
      "A retry must not create additional debit or credit.",
    ],
    page: "exchange",
    deliverable:
      "Submit a result showing independent calculations and observed amounts.",
  },
  {
    key: "EVENT-101",
    title: "Asynchronous delivery and retry",
    area: "Backend",
    level: "Intermediate",
    mode: "BANK",
    objective:
      "Follow a bank operation from HTTP response to outbox, failed delivery, redrive and notification.",
    contract: [
      "New event starts WAITING, with zero attempts and no notification.",
      "Three failed attempts result in DEAD; explicit requeue restores WAITING.",
      "A successful consumer creates one notification; repeated delivery is harmless.",
    ],
    page: "events",
    deliverable:
      "Record IDs and evidence linking the original and consumer requests.",
  },
  {
    key: "SEC-101",
    title: "Session and resource isolation",
    area: "Security",
    level: "Advanced",
    mode: "BANK",
    objective:
      "Verify authorization using only your own two synthetic training identities; never use another real learner’s data.",
    contract: [
      "Unauthenticated API requests are rejected with 401.",
      "A learner cannot access team administration.",
      "Foreign account identifiers are rejected and balances remain unchanged.",
    ],
    page: "api",
    deliverable:
      "Record observed statuses; use an authorized second synthetic identity for cross-account checks.",
  },
  {
    key: "INC-101",
    title: "Release candidate: retry behavior",
    area: "Incident investigation",
    level: "Intermediate",
    mode: "SANDBOX",
    objective:
      "Investigate a payment release candidate. Use the contract to design tests; a defect may be present.",
    contract: [
      "Initial balance: 1000.00 EUR; accepted payment decreases balance by its amount.",
      "First valid request: 201; identical key and amount: 200 with unchanged balance.",
      "Same key and different amount: 409. Invalid or insufficient amount must not debit.",
    ],
    page: "practice",
    deliverable:
      "Reproduce a discrepancy, create a failed QA result with the sandbox request ID, and link a bug report.",
  },
  {
    key: "INC-102",
    title: "Release candidate: exchange precision",
    area: "Incident investigation",
    level: "Advanced",
    mode: "SANDBOX",
    objective:
      "Investigate an exchange release candidate using boundary values and independent calculations.",
    contract: [
      "Initial EUR balance: 1000.00; USD balance: 0.00.",
      "Fee = round(amount × 0.01, 2), half up; receive = round((amount − fee) × 1.10, 2), half up.",
      "A valid new request debits the amount exactly; same key and payload does not change balances.",
    ],
    page: "practice",
    deliverable:
      "Document the mismatch, a failed result with the sandbox request ID, and a linked bug report.",
  },
] as const
export type PracticeTask = typeof practiceTasks[number]
