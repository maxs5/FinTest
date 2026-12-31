-- Practice assignments and isolated defect exercises. No bank table is modified.
CREATE TABLE qa_practice_progress (
  user_id UUID NOT NULL REFERENCES users(id),
  task_key TEXT NOT NULL CHECK(task_key IN ('BANK-101','BANK-102','BANK-103','EVENT-101','SEC-101','INC-101','INC-102')),
  status TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK(status IN ('IN_PROGRESS','SUBMITTED')),
  result_id UUID,
  bug_id UUID,
  balance_cents INTEGER NOT NULL DEFAULT 100000 CHECK(balance_cents BETWEEN 0 AND 100000),
  received_cents INTEGER NOT NULL DEFAULT 0 CHECK(received_cents BETWEEN 0 AND 110000),
  generation INTEGER NOT NULL DEFAULT 1 CHECK(generation BETWEEN 1 AND 5),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at TIMESTAMPTZ,
  PRIMARY KEY(user_id,task_key),
  FOREIGN KEY(result_id,user_id) REFERENCES qa_results(id,user_id),
  FOREIGN KEY(bug_id,user_id) REFERENCES qa_bugs(id,user_id),
  CHECK ((status='IN_PROGRESS' AND result_id IS NULL AND bug_id IS NULL AND submitted_at IS NULL) OR (status='SUBMITTED' AND result_id IS NOT NULL AND submitted_at IS NOT NULL))
);
CREATE TABLE qa_practice_calls (
  user_id UUID NOT NULL,
  task_key TEXT NOT NULL,
  request_id UUID NOT NULL,
  generation INTEGER NOT NULL CHECK(generation BETWEEN 1 AND 5),
  amount TEXT NOT NULL CHECK(length(amount)<=32),
  idempotency_key TEXT NOT NULL CHECK(length(idempotency_key)<=100),
  http_status INTEGER NOT NULL CHECK(http_status IN (200,201,400,409)),
  response JSONB NOT NULL CHECK(jsonb_typeof(response)='object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(user_id,task_key,request_id),
  FOREIGN KEY(user_id,task_key) REFERENCES qa_practice_progress(user_id,task_key)
);
CREATE INDEX qa_practice_calls_owner ON qa_practice_calls(user_id,task_key,created_at DESC);
