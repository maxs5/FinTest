ALTER TABLE cards ADD COLUMN spending_day DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')::date;

CREATE TABLE lab_exchanges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  source_account_id UUID NOT NULL,
  destination_account_id UUID NOT NULL,
  amount NUMERIC(20,8) NOT NULL CHECK(amount > 0),
  received NUMERIC(20,8) NOT NULL CHECK(received > 0),
  fee NUMERIC(20,8) NOT NULL CHECK(fee >= 0 AND fee < amount),
  rate NUMERIC(20,10) NOT NULL CHECK(rate > 0),
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id,idempotency_key),
  FOREIGN KEY(source_account_id,user_id) REFERENCES accounts(id,user_id),
  FOREIGN KEY(destination_account_id,user_id) REFERENCES accounts(id,user_id),
  CHECK(source_account_id <> destination_account_id)
);

CREATE TABLE lab_scenarios (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK(mode IN ('NONE','PAYMENT_RESPONSE_LOST')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Deterministic synthetic exchange quote, not live financial market rates.
INSERT INTO exchange_rates(base_currency,quote_currency,rate,fee_rate)
VALUES ('EUR','USD',1.10,0.01);
