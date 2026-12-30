CREATE TABLE qa_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
  specification TEXT NOT NULL CHECK(length(specification) BETWEEN 1 AND 4000),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','READY')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(id,user_id)
);
CREATE TABLE qa_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id),
  requirement_id UUID NOT NULL, title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
  preconditions TEXT NOT NULL DEFAULT '', steps TEXT NOT NULL CHECK(length(steps) BETWEEN 1 AND 4000),
  expected TEXT NOT NULL CHECK(length(expected) BETWEEN 1 AND 4000), postconditions TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL CHECK(priority IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  automation_ref TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(id,user_id), UNIQUE(user_id,automation_ref),
  FOREIGN KEY(requirement_id,user_id) REFERENCES qa_requirements(id,user_id)
);
CREATE TABLE qa_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
  notes TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(id,user_id), UNIQUE(user_id,title)
);
CREATE TABLE qa_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id),
  release_id UUID, title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
  source TEXT NOT NULL CHECK(source IN ('MANUAL','IMPORTED')),
  environment TEXT NOT NULL CHECK(environment IN ('LOCAL','QA','STAGE')),
  runner_run_id UUID, report_hash TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(id,user_id), UNIQUE(user_id,runner_run_id),
  FOREIGN KEY(release_id,user_id) REFERENCES qa_releases(id,user_id)
);
CREATE TABLE qa_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id),
  run_id UUID NOT NULL, case_id UUID, title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 500),
  status TEXT NOT NULL CHECK(status IN ('PASSED','FAILED','BLOCKED','SKIPPED')),
  evidence TEXT NOT NULL DEFAULT '', request_id UUID, duration_ms INTEGER CHECK(duration_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(id,user_id), UNIQUE(run_id,case_id),
  FOREIGN KEY(run_id,user_id) REFERENCES qa_runs(id,user_id),
  FOREIGN KEY(case_id,user_id) REFERENCES qa_cases(id,user_id)
);
CREATE TABLE qa_bugs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id),
  result_id UUID NOT NULL, title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
  steps TEXT NOT NULL CHECK(length(steps) BETWEEN 1 AND 4000),
  expected TEXT NOT NULL CHECK(length(expected) BETWEEN 1 AND 4000),
  actual TEXT NOT NULL CHECK(length(actual) BETWEEN 1 AND 4000),
  severity TEXT NOT NULL CHECK(severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','IN_PROGRESS','FIXED','VERIFIED')),
  retest_result_id UUID, fixed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(id,user_id), UNIQUE(user_id,result_id),
  FOREIGN KEY(result_id,user_id) REFERENCES qa_results(id,user_id),
  FOREIGN KEY(retest_result_id,user_id) REFERENCES qa_results(id,user_id)
);
CREATE INDEX qa_requirements_owner ON qa_requirements(user_id,created_at);
CREATE INDEX qa_cases_owner ON qa_cases(user_id,created_at);
CREATE INDEX qa_releases_owner ON qa_releases(user_id,created_at);
CREATE INDEX qa_runs_owner ON qa_runs(user_id,created_at);
CREATE INDEX qa_results_owner ON qa_results(user_id,created_at);
CREATE INDEX qa_bugs_owner ON qa_bugs(user_id,created_at);
