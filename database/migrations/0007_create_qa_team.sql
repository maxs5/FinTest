-- QA access roles are independent of the synthetic bank's user.role.
CREATE TABLE qa_team_roles (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('ADMIN','MENTOR'))
);
-- Only the explicitly bootstrapped owner may be administrator.
CREATE UNIQUE INDEX qa_team_single_admin ON qa_team_roles(role) WHERE role='ADMIN';

ALTER TABLE qa_invites ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE;
ALTER TABLE qa_invites ADD COLUMN role TEXT NOT NULL DEFAULT 'LEARNER'
  CHECK (role IN ('LEARNER','MENTOR','ADMIN'));
ALTER TABLE qa_invites ADD COLUMN revoked_at TIMESTAMPTZ;
ALTER TABLE qa_invites ADD COLUMN created_by UUID REFERENCES users(id);

CREATE TABLE qa_mentor_assignments (
  mentor_id UUID NOT NULL REFERENCES users(id),
  learner_id UUID NOT NULL REFERENCES users(id),
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (mentor_id,learner_id),
  CHECK (mentor_id<>learner_id)
);
CREATE INDEX qa_mentor_assignments_learner ON qa_mentor_assignments(learner_id);

CREATE TABLE qa_mentor_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id UUID NOT NULL REFERENCES users(id),
  learner_id UUID NOT NULL REFERENCES users(id),
  target_type TEXT NOT NULL CHECK(target_type IN ('requirement','case','release','run','result','bug')),
  target_id UUID NOT NULL,
  body TEXT NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX qa_mentor_comments_learner ON qa_mentor_comments(learner_id,created_at);
