# SalonOS AI

SalonOS AI is a multi-tenant salon management SaaS platform for the Indian market. This repository contains the Next.js and Supabase foundation, organization and branch access controls, and verified operational workflows for services, staff, customers, appointments, walk-ins, and the operational dashboard.

Sales and checkout, invoices, payments, refunds, daily close, inventory, messaging, and AI are not implemented yet. The approved product and architecture documents describe the intended scope; [project progress](docs/project-progress.md) records what has actually been implemented and verified.

## Baseline architecture

- Next.js App Router with TypeScript for the web application and server-side application architecture.
- PostgreSQL, Supabase Auth, Row Level Security, and (when needed) Supabase Storage through Supabase.
- Server-side RBAC together with PostgreSQL RLS for organization and branch isolation.
- A separate Python/FastAPI service only after a concrete AI requirement justifies it.
- Unit, integration, API, and Playwright end-to-end tests as the testing layers.

The detailed decisions and constraints live in [docs/architecture/README.md](docs/architecture/README.md) and [AGENTS.md](AGENTS.md).

## Repository layout

```text
AGENTS.md                         Development governance
README.md                         Project overview and setup guide
.env.example                      Variable names only; never credentials
src/
  app/                            Next.js App Router routes and layouts
  modules/                        Feature-based server, domain, and presentation code
  shared/                         Cross-module application utilities
  lib/                            Framework and Supabase adapters
docs/
  architecture/                   Architecture specifications and ADRs
    decisions/                    Accepted and proposed decision records
  product/                        PRD, roles, flows, and delivery backlog
  modules/                        Implemented module rules and limitations
  design/                         Frontend design foundation
  implementation-plans/           Reviewed phase plans (not feature implementations)
  research/                        Product and competitor research
supabase/
  migrations/                     Reviewed PostgreSQL schema migrations
  tests/                          Database and RLS tests
tests/
  unit/                           Pure logic tests
  integration/                    Database and RLS integration tests
  api/                            Server route/API contract tests
  e2e/                            Playwright end-to-end tests
```

The route and module directories reflect implemented scope. Planned modules do not imply that functionality exists; use project progress and each module's limitations as the implementation record.

## Development setup

### Prerequisites

- Node.js 22.12 or later for the pinned test toolchain (Next.js itself requires Node.js 20.9 or later).
- npm 11 or a compatible npm release.
- Docker Desktop or another Docker-compatible container runtime for local Supabase and RLS tests.
- A local Supabase stack or dedicated non-production Supabase project.

### Initial setup

1. Run `npm ci`.
2. Copy `.env.example` to `.env.local`; fill in only the local Supabase URL and publishable key.
3. Run `npx supabase start` to launch the local stack described by `supabase/config.toml`.
4. Copy the local API URL and publishable key printed by the CLI into `.env.local`.
5. Run `npx supabase db reset` to apply reviewed migrations to the local database.
6. Run `npm run dev` and open `http://localhost:3000`.
7. Run `npx playwright install chromium` once, then run `npm run test:unit`, `npm run test:db`, `npm run test:api`, and `npm run test:e2e` for the foundation checks.

The Supabase local CLI is project-pinned in `package-lock.json`. Do not run database reset commands against a linked or production database; local reset removes local development data.

## Environment variables

`.env.example` contains public Supabase connection variable names and descriptions only. The application does not require a service-role key and must never receive one in a browser bundle.

## Architecture decisions

- [Architecture baseline](docs/architecture/README.md)
- [ADR-0001: Next.js and Supabase baseline](docs/architecture/decisions/ADR-0001-nextjs-supabase-baseline.md)
- [ADR-0002: Multi-tenant authorization boundary](docs/architecture/decisions/ADR-0002-multi-tenant-authorization.md)
- [ADR-0003: Defer a separate AI service](docs/architecture/decisions/ADR-0003-defer-separate-ai-service.md)
- [ADR-0005: Preserve financial changes as immutable records](docs/architecture/decisions/ADR-0005-financial-records-and-audit.md)
- [ADR-0012: Appointment-bound financial transaction contracts](docs/architecture/decisions/ADR-0012-financial-transaction-contracts.md)
- [ADR-0006: Persist resumable onboarding](docs/architecture/decisions/ADR-0006-resumable-onboarding.md)
- [REA verification note](docs/architecture/REA.md)

## Verification status

The authentication and tenant foundation, plus operational modules 1–6, have passed their recorded verification gates. Current check evidence and financial implementation status are recorded in [project progress](docs/project-progress.md). Financial schema and workflows remain specifications only. The Supabase SSR package is documented as beta, so its pinned version should be reviewed during dependency updates.
