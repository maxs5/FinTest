# FinTest

FinTest is a fictional digital bank and QA playground for manual, API, database, security, performance, and automated testing without real money.

## Product

- Digital banking: authentication, accounts, transactions, transfers, cards, simulated payments, exchange and notifications.
- QA Workspace: requirements, test cases, checklists, test runs, bugs, releases, test data, environments, API playground, logs and reports.
- Traceability: Requirement → Test → Run → Bug → Release.
- Controlled reproducible defects through the Bug Engine.

All displayed banking and QA data is synthetic.

## Architecture

- React 19 + TypeScript
- Tailwind CSS 4
- Vite 8
- Node.js/TypeScript Vercel-compatible REST API
- PostgreSQL
- GitHub → Vercel Preview → Production (PROD-SIM)
- Modular monolith first

Financial rules belong in backend services. Protected resources require backend authorization. Money uses exact arithmetic. Critical state changes are atomic and idempotent.

## Repository structure

The current frontend remains at the repository root while the architecture is stabilized.

pnpm-workspace.yaml now defines the root application and future apps/* and packages/* workspace boundaries. Real packages are added only when they have a consumer; empty placeholder packages are forbidden.

Database migrations live under database/migrations and are executed explicitly with pnpm db:migrate. The migration runner keeps a checksum history in public.schema_migrations and never runs automatically as part of a normal Vercel build.

The Stage 10 domain schema is documented in docs/architecture/DATABASE_SCHEMA.md and is introduced by database/migrations/0002_create_fintech_schema.sql.

## Status

| Stage | Status |
| --- | --- |
| 01 — GitHub Repository | Complete |
| 02 — Vercel Project | Complete |
| 03 — Monorepo Foundation | Complete |
| 04 — TypeScript and Tooling | Complete |
| 05 — Frontend Foundation | Complete |
| 06 — Backend/API Foundation | Complete |
| 07 — PostgreSQL Connection | Complete |
| 08 — Environment Configuration | Complete |
| 09 — Database Migrations | Complete |
| 10 — Database Schema | In progress |
| 11–45 | Not started |

The current UI is still a synthetic presentation layer. Stages 05–09 established the frontend, API, PostgreSQL connection, environment boundaries and migration infrastructure. Stage 10 introduces the persistent fintech domain schema; application services and seeded data remain later stages.

## Development

Requirements: Node 22 and pnpm 10.34.3.

pnpm install
pnpm dev

Checks currently available:

pnpm format
pnpm format:check
pnpm typecheck
pnpm check
pnpm build
pnpm db:migrate

The production build runs typecheck, format check, lint, and then Vite build. These quality gates have been verified on Vercel.

Do not commit environment files, credentials, tokens, private keys, build output, logs or platform-local state.

## Branch strategy

- main is production-ready baseline.
- Use feature/*, fix/*, chore/*, or docs/*.
- Work starts from the latest main.
- Open a pull request into main.
- Never push feature work directly to main.
- Vercel Preview is the QA deployment for pull requests.
- Never bypass failing quality gates.

## Roadmap

See TECHNICAL_ROADMAP.md for the authoritative development state and next action.

## First vertical slice

React UI → API → service → repository → PostgreSQL → dashboard

It starts only after the foundation stages have been verified.

## First working vertical slice (local development)

A private synthetic learner can register with a fictional email ending in .test,
sign in/out, see a seeded EUR account and an assigned recipient, send an atomic
transfer, check the ledger and inspect the audit request ID. The API Playground
uses real HTTP requests, and /openapi.json is importable into Postman.
Other navigation sections retain their existing design previews and are labeled.

Run the free disposable local sandbox (no Neon credential required):

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm test
pnpm lab:local
```

Open http://127.0.0.1:4173 after the local lab starts. The local database is
in-memory PostgreSQL (PGlite); restarting resets it. Only invented training data
belongs here. Do not use real passwords, bank data or real funds.

Before deploying to an authenticated QA preview, confirm the exact Neon
environment and migration checksums, review signup abuse prevention/rate limits,
and run migrations explicitly there. No production migration or deployment is
part of the local verification. Login/password recovery and other banking and
QA workspace functions continue in later stages. The remote application needs
its own database, release and live browser acceptance checks.

Production registration is disabled by default (FINTEST_ENABLE_PUBLIC_SIGNUP=false). Leave it disabled until public rate limiting and retention are implemented and reviewed.

### Stage 2: cards, payments, exchange, and QA agents

Virtual cards, freeze/unfreeze and limits, payments with idempotent retry, and fixed EUR→USD exchange now use the real backend. Migration 0004 creates learner-scoped exchange records and local incident state. The one-shot payment response-loss scenario is available **only** in `pnpm lab:local` and in the disposable test runner, not in hosted Vercel.

Agent interface: `pnpm --silent qa:agent list`, `pnpm --silent qa:agent run regression`. The JSON report comes from executed Node tests, not an AI-generated summary. See [agent QA workflow](docs/qa-agent-workflow.md) for roles, requirements, and safe execution. External LLM orchestration is a subsequent stage. Hosted registration defaults to disabled, including Preview; enable it only after a separate QA database has been verified. Browser smoke: install Chromium with `pnpm exec playwright install chromium`, build, then `pnpm --silent qa:agent run browser` or `pnpm test:e2e`. Its local web server is fresh and disposable.

### Stage 3: persisted QA workspace and real MCP

The QA workspace uses session-scoped SQL requirements, cases, release plans, manual runs, results and defects. Imported agent reports map to a case by its exact automation test name. Imported evidence is labelled as supplied evidence, not independently authenticated. A defect can become VERIFIED only via a later passed result for the same case after FIXED. No fabricated metrics.

- `pnpm build && pnpm lab:workspace` starts the local synthetic bank + persistent QA workspace on 127.0.0.1:4173. Database files are local and ignored by Git; normal restart retains them.
- `pnpm lab:local` starts a disposable copy instead. Browser tests use 4174, never the workspace database.
- `pnpm qa:mcp` provides a real local stdio MCP server. See [MCP connection and exercise](docs/qa-mcp.md).
- `pnpm test:mcp` validates MCP handshake, tool discovery, real HTTP workspace writes, execution and report import; `pnpm test:persistence` validates reopening a temporary database without rerunning migrations.
- Hosted environments require separately verified Neon QA database + migration 0005; no production migration or remote MCP has been performed.

### Stage 4: isolated hosted QA + Remote MCP candidate

Invite-only training team, learner data isolation, explicit QA instance/host/database guard with no DATABASE_URL fallback, checked migration bootstrap, OAuth authorization code + PKCE, public registered clients with exact allowed redirect, scoped bearer MCP, token rotation/revocation. Banking paths routed through one function. See [cloud QA setup](docs/cloud-qa.md). No cloud project or Neon resources have been provisioned by this stage. Hosted MCP remains disabled by default and must be verified using dedicated QA credentials. Legacy direct db:migrate is intentionally disabled; use the explicit QA bootstrap only.
