-- Transactional outbox and a durable, learner-scoped training consumer.
CREATE TABLE lab_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('TRANSFER_COMPLETED','PAYMENT_COMPLETED','EXCHANGE_COMPLETED')),
  operation_id UUID NOT NULL,
  source_request_id UUID NOT NULL,
  payload JSONB NOT NULL CHECK(jsonb_typeof(payload)='object'),
  status TEXT NOT NULL DEFAULT 'WAITING' CHECK(status IN ('WAITING','RETRY','DEAD','PROCESSED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
  last_error TEXT,
  notification_id UUID UNIQUE REFERENCES notifications(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  UNIQUE(user_id,event_type,operation_id),
  UNIQUE(id,user_id),
  CHECK ((status='PROCESSED' AND notification_id IS NOT NULL AND processed_at IS NOT NULL) OR (status<>'PROCESSED' AND notification_id IS NULL AND processed_at IS NULL)),
  CHECK ((status='WAITING' AND attempts=0) OR (status='RETRY' AND attempts BETWEEN 1 AND 2) OR (status='DEAD' AND attempts=3) OR (status='PROCESSED' AND attempts BETWEEN 1 AND 3))
);
CREATE INDEX lab_events_owner_status ON lab_events(user_id,status,created_at DESC);
CREATE TABLE lab_event_attempts (
  event_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id),
  idempotency_key TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('PROCESS','REQUEUE')),
  mode TEXT NOT NULL CHECK(mode IN ('SUCCESS','SIMULATE_FAILURE','NONE')),
  result_status TEXT NOT NULL CHECK(result_status IN ('WAITING','RETRY','DEAD','PROCESSED')),
  result_attempts INTEGER NOT NULL CHECK(result_attempts BETWEEN 0 AND 3),
  request_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(event_id,idempotency_key),
  FOREIGN KEY(event_id,user_id) REFERENCES lab_events(id,user_id) ON DELETE CASCADE
);
CREATE INDEX lab_event_attempts_owner ON lab_event_attempts(user_id,created_at DESC);

CREATE INDEX audit_log_request_id_idx ON audit_log(user_id,(metadata->>'requestId'));
CREATE INDEX audit_log_source_request_id_idx ON audit_log(user_id,(metadata->>'sourceRequestId'));
