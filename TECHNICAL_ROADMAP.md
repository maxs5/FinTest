# FinTest — Technical Roadmap

## Current state

CURRENT STAGE: 10 — Database Schema

- [x] 01 — GitHub Repository
- [x] 02 — Vercel Project
- [x] 03 — Monorepo Foundation (workspace boundaries established)
- [x] 04 — TypeScript and Tooling (typecheck, formatting, and lint checks pass on Vercel)
- [x] 05 — Frontend Foundation (Vercel quality gate passed)
- [x] 06 — Backend/API Foundation
- [x] 07 — PostgreSQL Connection
- [x] 08 — Environment Configuration
- [x] 09 — Database Migrations
- [~] 10 — Database Schema
- [ ] 11 — Seed/Test Data
- [ ] 12–45 — Core fintech, QA Workspace and quality engineering

Verified Vercel state:
- Project: fin-test
- Framework: Vite
- GitHub: maxs5/FinTest
- Production deployment: READY
- Preview deployment from chore/verify-vercel: READY

Current application state:
- React/Vite/Tailwind presentation UI exists.
- Vercel-compatible Node REST API exists under /api.
- PostgreSQL connection foundation exists through Neon serverless driver.
- DATABASE_URL is expected only as a server-side environment variable.
- Versioned database migration infrastructure now exists.
- Automated test suite and persistent fintech domain schema do not exist yet.
- Largest inspected source file is below the 1,500-line hard limit.

## Development rule

PLAN → IMPLEMENT → VERIFY → TEST → DOCUMENT → COMPLETE → NEXT

## Architecture

- Modular monolith first.
- React + TypeScript frontend.
- Node.js + TypeScript Vercel-compatible REST API.
- PostgreSQL.
- Route/Controller → Validation → Service → Repository → DB.
- Business rules stay outside UI.
- Shared types/validation/UI are reusable.
- Money uses exact arithmetic.
- Critical financial changes are atomic.
- Critical repeated operations are idempotent.
- Backend enforces object-level authorization.
- No mandatory Docker.
- No paid services or paid APIs.
- No file over 1,500 lines.

## Monorepo rule

pnpm-workspace.yaml defines:
- root application .
- future applications under apps/*
- future shared packages under packages/*

Do not create placeholder packages without a real consumer. Database, docs and test directories are introduced when their corresponding stage requires them.

## Environments

| Environment | Purpose | Mapping |
|---|---|---|
| DEV | Development/debugging | Local |
| QA | Main testing | Vercel Preview |
| STAGE | Release candidate | Selected Preview |
| PROD-SIM | Production-like simulation | Vercel Production |

## QA model

Requirement → Test Case/Checklist → Test Run → Bug → Fix → Retest → Release

## Forbidden

- Direct changes to main.
- Unverified functionality presented as implemented.
- Secrets in git.
- Unnecessary duplication.
- Business logic hidden in UI.
- Keeping both sides of a merge conflict: choose only the new intended version.

## Documentation

When product behavior, architecture, setup or workflow changes:
1. Update this roadmap.
2. Update README.md.
3. Update relevant QA/requirements documentation.
4. Record release impact.

## Branch

Current working branch: feat/database-schema

All work must use a new branch. main is never edited directly.

## Stage 05 scope

- Stable client-side navigation based on URL hashes so a selected workspace page survives refresh.
- Central page validity checks so unknown hashes fall back to Overview.
- Lazy loading remains the default for larger Banking and QA page groups.
- A root React error boundary prevents an isolated render failure from leaving a blank application shell.
- Loading state is exposed with accessible status semantics.
- No new runtime dependency is introduced in this stage.

Stage 05 is not complete until the full Vercel quality gate passes: typecheck, format check, lint and production build.

## Stage 06 scope

- Vercel-compatible Node REST endpoint at GET /api/health.
- Explicit rejection of unsupported HTTP methods.
- API code included in the TypeScript quality gate.
- No persistence or domain business logic introduced.

Stage 06 is complete after successful Vercel deployment verification.

## Stage 07 scope

- PostgreSQL provider selected with the no-paid-services constraint.
- Serverless PostgreSQL driver added without exposing database credentials to the client.
- DATABASE_URL reserved as the server-side connection variable.
- GET /api/db-health verifies database reachability with SELECT 1.
- Database provider details isolated from future domain services.
- No migrations, schema or seed data are introduced yet.

Stage 07 is complete after the real Neon database was connected and the Vercel database health endpoint returned 200.

## Stage 08 scope

- Central server configuration module introduced.
- DATABASE_URL parsing removed from individual API routes.
- Safe .env.example added without credentials.
- DEV, QA, STAGE and PROD-SIM configuration mapping documented.
- Server-only secrets explicitly separated from browser configuration.
- Environment configuration rules documented for Vercel and local development.

Stage 08 is complete after the quality gate passed on Vercel with the centralized configuration in place.

## Stage 09 scope

- Versioned SQL migrations introduced under database/migrations.
- Migration metadata stored in public.schema_migrations.
- Applied migration checksums are verified to prevent silent edits.
- Migration batches run in a PostgreSQL transaction.
- A transaction-level advisory lock serializes concurrent migration runners.
- db:migrate provides one explicit migration command.
- Vercel quality gate passed after the lockfile was regenerated and deployed successfully.

Stage 09 is complete at the repository/deployment level; the migration runner still requires an explicit execution against the configured Neon database before production data work begins.

## Stage 10 scope

- Core fintech domain schema introduced through 0002_create_fintech_schema.sql.
- Users, multi-currency accounts and transaction ledger are persisted.
- Transfers and payments have durable idempotency keys.
- Virtual cards, exchange rates and notifications have persistent models.
- Audit events have a dedicated append-oriented table.
- Monetary values use PostgreSQL NUMERIC rather than floating-point types.
- Domain constraints and indexes protect basic data integrity and query paths.
- Schema architecture is documented separately from migration mechanics.

Stage 10 is complete only after the migration is applied successfully to the configured Neon database, the schema is inspected, and the Vercel quality gate passes.

## Next

Apply and verify the Stage 10 schema against Neon, then proceed to Stage 11 — Seed/Test Data.

## First vertical slice — local implementation

- [x] Repair unapplied SQL migration syntax and duplicate definitions;
      migration filenames accept the existing underscore convention.
- [x] Private test users, session cookies and per-learner seed accounts.
- [x] Authenticated accounts, EUR transfers, ledger, audit log, actual API client.
- [x] Disposable PostgreSQL local sandbox and HTTP regression tests.
- [ ] Confirm target Neon QA migration history; run migrations in QA, never
      overwrite a previously applied checksum.
- [ ] Verify deployment and live browser entry point; add signup rate limiting
      and retention/cleanup policy before any public rollout.
- [ ] Add controllable fault engine, payments, cards, FX and richer data/reset.
- [ ] Persist requirements, cases, checklists, runs, bugs and release traceability.
- [ ] Add deeper API/SQL/log practice, test runner/reporting, controlled async
      events and environment/version comparisons.

The new work is not a confirmed Vercel/Neon deployment. Do not claim the old
static pages are functional just because they render. The first transfer path
must pass HTTP, database and browser checks before promoting it.

### Stage 2 — synthetic cards, payments, FX and agent-first QA

Implemented in the feature branch: real API/UI, user-scoped records, exact decimal calculations, UTC spending limit, replay protection, audit and ledger linkage; isolated one-shot payment response loss; executable agent catalog and JSON regression report. No production migrations or data changes. First Playwright UI smoke and CI artifacts added. Next: expanded UI automation, isolated QA deployments, persisted QA workspace and safe agent interfaces. Hosted AI orchestration and MCP are not yet connected.

### Stage 3 — persistent QA workspace and agent tool protocol
Implemented in the feature branch: user-scoped requirements, cases, release plans, manual runs and immutable recorded results, defects and verified retest gate; actual counts and traceability; report import and automation mapping; local PGlite workspace with checksum-verified migrations, disposable testing separate from persistent workspace. Real MCP stdio (official SDK) authenticates synthetic users, reads contract/workspace, writes allowlisted items and runs/imports real suites. CI adds MCP and persistence tests. No remote AI/model orchestration, QA cloud DB migration, or production deployment yet. Next: isolated hosted QA environment, remote authenticated MCP, actual agent orchestration and review, broader test suites.

### Stage 4 — isolated closed-group hosted QA and remote MCP
Code implemented: required dedicated QA database identity, guarded bootstrap and invitation-bound registration, OAuth/PKCE public client DCR with exact redirect allowlist, scoped remote MCP, consent, token rotation/revocation, per-user agent removal, single hosted gateway. Local HTTP SDK test; actual Vercel/Neon provisioning and remote AI-client validation depend on account access and QA project choice. No production DB deployment. Next: cloud job runner with real test isolation and authenticated results; team roles/sharing only after owner decision.
