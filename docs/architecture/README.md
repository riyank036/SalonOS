# Architecture baseline

Status: proposed foundation, 2 December 2026.

## Intent

SalonOS AI will be a web-based, multi-tenant SaaS platform for salons in India. This document establishes the technical starting point. It does not approve domain schemas, user journeys, third-party integrations, or deployment topology; those require later, reviewed decisions.

## Chosen baseline

| Concern | Initial decision | Boundary |
| --- | --- | --- |
| Web and backend | Next.js App Router, TypeScript, server-side application architecture | Server code owns authorization and validation. |
| Data | PostgreSQL through Supabase | Schema migrations, tenancy design, and RLS precede feature delivery. |
| Identity | Supabase Auth | Auth flows are deferred; use documented SSR/cookie patterns when introduced. |
| Authorization | Server-side RBAC plus PostgreSQL RLS | Both layers must enforce organization and branch scope. |
| Object storage | Supabase Storage when required | Buckets and policies are deferred until a storage use case is approved. |
| AI services | Keep within the application initially | Introduce Python/FastAPI only with a documented concrete justification. |
| Testing | Unit, integration, API, and Playwright E2E | Tests are introduced alongside the feature and security boundary they cover. |

The financial business contract is accepted in [ADR-0012](decisions/ADR-0012-financial-transaction-contracts.md), building on [ADR-0005](decisions/ADR-0005-financial-records-and-audit.md). The detailed [technical implementation blueprint](../implementation-plans/financial-implementation-blueprint.md) is documentation only; no financial tables, routes, or migrations exist. Proposed [ADR-0013](decisions/ADR-0013-financial-cancellation-and-event-time.md) clarifies the full-cancellation amount and post-lock event clock without editing either accepted ADR. It must be accepted before migration. Numeric discount defaults remain intentionally absent and fail closed; refund requester self-approval is denied for all MVP orgs with no one-person override. Refund approval amount, payout-actor overlap, and zero-adjusted-charge cancellation lifecycle remain unresolved and gate those commands. Accountant/legal review gates printable/tax-compliance claims only.

## Non-negotiable invariants

1. Every business record will have an explicit organization ownership model; branch ownership is explicit wherever a record is branch-scoped.
2. Server-side authorization and database RLS each independently constrain access; the UI is not a security boundary.
3. Money is represented/calculated with PostgreSQL `numeric` and exact decimal boundaries; financial transaction rules are specified before feature implementation.
4. Critical multi-record operations run inside database transactions.
5. Secrets are server-only and never committed.

## Deferred decisions

- Package manager and exact dependency versions.
- Design system and styling approach.
- Domain model and migration sequence.
- Authentication methods, roles, membership model, and session policy.
- Hosting, CI/CD, observability, backup, retention, and disaster recovery policy.
- WhatsApp provider, payments provider, and AI model/provider choices.

These are intentionally deferred to avoid treating an unvalidated choice as architecture.

## Official references checked

- [Next.js installation](https://nextjs.org/docs/app/getting-started/installation): App Router documentation currently lists Node.js 20.9 as its minimum and supports the App Router setup.
- [Supabase SSR client guidance](https://supabase.com/docs/guides/auth/server-side/nextjs): documents cookie-based SSR and `@supabase/ssr` for JavaScript/TypeScript applications.
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security): documents enabling RLS and creating explicit policies; RLS-enabled tables have no publishable-key API access until policies exist.
- [Supabase changelog](https://supabase.com/changelog.md): reviewed before recording the baseline; no breaking change relevant to this unimplemented Next.js/Supabase foundation was identified.
