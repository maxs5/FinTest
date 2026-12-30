CREATE TABLE qa_deployment_identity (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK(singleton),
  instance_id UUID NOT NULL,
  environment TEXT NOT NULL CHECK(environment='qa')
);
CREATE TABLE qa_invites (
  code_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE qa_auth_attempts (
  email_hash TEXT PRIMARY KEY, attempts INTEGER NOT NULL CHECK(attempts>0),
  window_start TIMESTAMPTZ NOT NULL
);
CREATE TABLE qa_oauth_clients (
  client_id TEXT PRIMARY KEY, metadata JSONB NOT NULL, expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE qa_oauth_pending (
  request_hash TEXT PRIMARY KEY, csrf_hash TEXT NOT NULL, client_id TEXT NOT NULL REFERENCES qa_oauth_clients(client_id),
  redirect_uri TEXT NOT NULL, state TEXT, challenge TEXT NOT NULL, resource TEXT NOT NULL,
  scopes TEXT[] NOT NULL, expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE qa_oauth_codes (
  code_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES qa_oauth_clients(client_id),
  user_id UUID NOT NULL REFERENCES users(id), redirect_uri TEXT NOT NULL,
  challenge TEXT NOT NULL, resource TEXT NOT NULL, scopes TEXT[] NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL, consumed_at TIMESTAMPTZ
);
CREATE TABLE qa_oauth_tokens (
  token_hash TEXT PRIMARY KEY, grant_id UUID NOT NULL, client_id TEXT NOT NULL REFERENCES qa_oauth_clients(client_id),
  user_id UUID NOT NULL REFERENCES users(id), kind TEXT NOT NULL CHECK(kind IN ('access','refresh')),
  resource TEXT NOT NULL, scopes TEXT[] NOT NULL, expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ
);
CREATE INDEX qa_oauth_token_grant ON qa_oauth_tokens(grant_id);
CREATE INDEX qa_oauth_token_user ON qa_oauth_tokens(user_id);
