# SalonOS AI Development Guide

This file governs all work in this repository. It applies to people and automated agents.

## Product and delivery boundaries

- Build original software only. Do not copy proprietary competitor code, designs, branding, screenshots, copy, or assets.
- Follow approved architecture, product requirements, and documented decisions. Architecture documents become authoritative once approved; propose a decision record before materially changing them.
- Keep the application interface and all project documentation in English. AI-powered customer conversations may support English, Hindi, and Gujarati; this does not authorize UI localization.
- Do not implement speculative functionality. Record assumptions, limitations, failures, and unfinished work accurately.
- Do not present mock, fixture, or generated data as real salon business data.
- Do not claim that a feature works until it has been verified at an appropriate level.
- Never deploy to production, send real customer messages, or perform irreversible production actions without explicit authorization.

## Engineering standards

- Prefer modular, maintainable, strongly typed TypeScript. Keep domain logic independent of rendering and transport concerns.
- Use the Next.js App Router and server-side application architecture as the default platform boundary. Add a separate Python/FastAPI AI service only for an approved, concrete AI need that cannot be justified in the Next.js application.
- Avoid unnecessary dependencies, premature abstractions, and premature microservices. State the reason, maintenance cost, and security implications before adding a material dependency or service.
- Validate every untrusted input on the server, including route parameters, form input, API bodies, webhook payloads, and tenant context.
- Use database transactions for critical operations that change related business state, including money, inventory, appointments, memberships, commissions, and audit trails.
- Use decimal-safe monetary representations and calculations. Never use binary floating-point values for currency.
- Keep secrets in environment variables or an approved secret manager. Never commit secrets, service-role keys, tokens, credentials, customer exports, or production configuration.

## Security and multi-tenancy

- Enforce organization and branch isolation on the server for every query, mutation, storage operation, background operation, and integration callback.
- Frontend checks are only user-experience aids. Never rely on frontend checks as the only security control; never use them as the only authorization control.
- Use server-side RBAC and PostgreSQL Row Level Security (RLS) together. Every exposed data table must have explicit RLS enabled and policies reviewed and tested for its actual access model.
- Do not expose Supabase secret/service-role credentials to browser code. `NEXT_PUBLIC_` values are public by design.
- Do not use user-editable auth metadata as an authorization source. Treat RLS policy changes, privileged functions, storage policies, and auth changes as security-sensitive and test them.
- Record an audit trail for security-sensitive and financially material actions once those capabilities are introduced.

## Data, migrations, and integration rules

- PostgreSQL through Supabase is the system of record. Keep schema changes in reviewed migrations; document data ownership, tenancy keys, and RLS implications.
- Inspect current official Supabase documentation and changelog before changing Supabase configuration, SDK usage, Auth, Storage, RLS, or CLI workflows.
- Design retries and external callbacks to be idempotent. Verify webhook authenticity before processing.
- Treat personal data, payment information, messages, and business data as confidential. Minimize collection and avoid logging sensitive values.

## Quality and verification

- Add tests for important business rules and security boundaries. Use unit tests for pure logic, integration tests for database/RLS behavior, API tests for route contracts, and Playwright tests for critical end-to-end journeys.
- Run the relevant checks before handoff and report exactly what was run and what was not run.
- Keep accessibility, error handling, observability, and failure behavior within the definition of done for production features.

## REA competitor-investigation rule

> REA should be the preferred reverse-engineering tool, not an optional suggestion. If REA is unavailable, the agent should report that limitation instead of silently skipping the investigation or pretending it used REA.

Before any competitor investigation, verify REA's current documentation, installation requirements, supported capabilities, and available integrations. Use only documented REA tools and preserve its evidence and limitations. Do not investigate competitors by copying protected expression; use findings only to inform original product requirements and independently designed implementations.

## Documentation and decision records

- Put durable architecture and process documentation in `docs/`.
- Add an ADR for consequential choices such as a new service, database access pattern, authorization model, dependency with material lock-in, or a deviation from this baseline.
- ADRs are immutable once accepted; supersede them with a new ADR rather than silently editing the decision.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
