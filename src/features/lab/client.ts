export type User = {
  id: string
  name: string
  email: string
  role?: "LEARNER" | "MENTOR" | "ADMIN"
}
export type Account = {
  id: string
  currency: string
  balance: string
  available_balance: string
  status: string
}
export type Recipient = {
  id: string
  currency: string
  name: string
}
export type AccountsPayload = {
  accounts: Account[]
  recipients: Recipient[]
}
export type Transaction = {
  id: string
  account_id: string
  type: string
  status: string
  direction: string
  amount: string
  currency: string
  balance_after: string
  reference: string | null
  description: string
  created_at: string
}
export type Transfer = {
  id: string
  amount: string
  currency: string
  status: string
  replayed: boolean
}
export type Audit = {
  id: string
  action: string
  entity_type: string
  entity_id: string
  metadata: Record<string, unknown>
  created_at: string
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public requestId?: string,
  ) {
    super(message)
  }
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload || !("data" in payload))
    throw new ApiError(
      response.status,
      payload?.error ?? "SERVICE_UNAVAILABLE",
      payload?.meta?.requestId,
    )
  return payload.data as T
}
export function money(amount: string, currency = "EUR") {
  // Presentation only; all balance operations are in PostgreSQL.
  return currency + " " + amount.replace(/(\.\d{2})0+$/, "$1")
}
