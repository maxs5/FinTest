CREATE TABLE lab_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX lab_sessions_user_idx ON lab_sessions (user_id);

CREATE TABLE lab_recipients (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  account_id UUID NOT NULL UNIQUE REFERENCES accounts(id)
);
