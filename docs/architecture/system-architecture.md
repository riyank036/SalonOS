# System Architecture

Status: proposed outside accepted decisions. See ADR-0001, ADR-0002, ADR-0003, ADR-0004, ADR-0005 and [ADR-0012](decisions/ADR-0012-financial-transaction-contracts.md) for the accepted MVP financial contract. [ADR-0013](decisions/ADR-0013-financial-cancellation-and-event-time.md) proposes two technical clarifications and is not accepted. The implementation blueprint is [here](../implementation-plans/financial-implementation-blueprint.md). No financial schema or handlers are implemented yet.

## Architectural style

SalonOS AI starts as a **modular monolith**: one Next.js App Router application with server-side modules, one PostgreSQL database through Supabase, Supabase Auth and Supabase Storage only where a concrete file requirement exists. This is sufficient for the pilot and avoids premature distributed consistency, deployment and access-control complexity.

```text
Browser (Next.js Server/Client Components)
       |
       | authenticated requests / server actions / route handlers
       v
Next.js modular monolith
  presentation -> application use cases -> domain policies -> repositories
       |               |                      |
       |               +-> audit/outbox         +-> authorization/context
       v
Supabase Auth | PostgreSQL + RLS | Storage (later)
       |
       +-> third-party adapters / job runner (later, server-only)
```

## Frontend

- Next.js App Router with TypeScript. Default to Server Components for data rendering and Client Components only for necessary interaction.
- Route groups reflect product surfaces, not database tables: setup, front desk, staff, owner and future customer access.
- UI receives an explicit active branch selection but treats it as untrusted input; the server re-resolves membership and scope for every request.
- Forms submit to server-side handlers/route handlers with schema validation; browser validation is usability only.
- No direct browser use of privileged database keys or service-role client.

## Backend modules

Each module owns application use cases, policies, repository interfaces, validation schemas and tests. Initial module boundaries:

| Module | Responsibilities | Owns |
| --- | --- | --- |
| identity-access | auth session adaptation, memberships, role capabilities, tenant context | membership/authorization decisions |
| organization | organizations, branches, hours/config | organization setup |
| catalog | services, categories, staff eligibility | service availability inputs |
| customer | customers, contacts, notes, follow-ups | customer timeline |
| scheduling | appointments, walk-ins, lifecycle/conflicts | appointment state |
| sales | one appointment-bound sale draft, immutable service-line snapshots, invoice finalization/reissue, manual payments, corrections/refunds | monetary documents; never owns or duplicates appointment/customer/service/staff records |
| audit | material-action audit events, outbox records | immutable operational evidence |
| reporting | operational dashboard and later daily-close read models/queries | derived branch-day views |
| inventory | future product and movement ledger | stock state |
| engagement | future notifications/integrations | consented message lifecycle |
| ai-assist | future draft/advisory requests only | scoped AI request/action records |

Modules communicate in-process through explicit application interfaces and transactionally persisted domain/outbox events; they do not reach into another module’s tables without an agreed repository/query boundary.

The Sales module consumes completed `appointment_services` through explicit same-tenant/branch/appointment composite FKs and a uniqueness guard. It derives customer identity through the appointment and reads staff/price attribution from the service-line snapshot. Walk-ins remain appointments. Financial transaction and correction rules are specified in ADR-0012 and the [database schema](database-schema.md); full cancellation amount and post-lock event-date implementation await ADR-0013 review. Product/non-appointment sales and inventory movements remain deferred.

## Database and tenant context

- PostgreSQL is the source of truth; Supabase Data API exposure is minimized. Server use cases use a request-scoped database client carrying the authenticated user JWT where RLS must apply.
- Tenant context contains verified `user_id`, `organization_id`, capability set and allowed branch IDs. It is resolved from membership rows—not client claims or editable user metadata.
- Every tenant-owned table carries `organization_id`. Branch-operational tables have `branch_id NOT NULL`; organization-wide tables explicitly permit a null branch only where documented in [database schema](database-schema.md).
- Application authorization checks precede data access. RLS is the independent final boundary.

## Authentication and authorization

- Supabase Auth establishes identity and cookie-based server session using current documented SSR patterns when implemented.
- Application membership, roles and branch assignment reside in PostgreSQL application tables, not `user_metadata`.
- Permission evaluation is capability + organization + branch + resource/assignment aware. See [user roles](../product/user-roles.md) and [security architecture](security-architecture.md).

## Storage

Supabase Storage is deferred. If later used for customer consent forms, invoices or supplier documents, storage object keys must contain organization/branch ownership, bucket policies must mirror database authorization, uploads must be validated/scanned by an approved process, and file metadata must be stored in an organization-owned table. Do not store arbitrary customer media in MVP.

## Background jobs and integrations

No worker/service is required for the MVP. Future notifications, imports, provider callbacks and long-running reports use a durable outbox/job table processed by an authenticated server worker. A job stores organization/branch context, idempotency key, payload reference and retry state; it never trusts queue payload tenancy alone.

Integrations are adapters behind application interfaces. Payment gateways, WhatsApp, SMS/email, biometric devices and accounting systems are all deferred pending provider and compliance choices.

## AI boundary

AI remains in the Next.js server-side application initially and may only perform scoped, read-only/draft/advisory actions. It receives a minimized, server-authorized context and cannot mutate appointments, prices, payments or customer data directly. A separate FastAPI service requires a new ADR with concrete workload, interface, tenancy, observability, evaluation and operational rationale.

## Failure handling and observability

- Use typed domain/application errors mapped to stable user-safe responses; do not reveal tenant existence, secrets or internal stack details.
- Generate/propagate request correlation IDs. Log structured event name, actor type/id, organization/branch identifiers where safe, result and duration; redact PII, credentials and raw payment data.
- Track unexpected errors and operational metrics separately from audit logs. Audit records are durable business evidence, not debug logs.
- Use transactional outbox semantics for events that must not be lost after committed money/state changes. Retries must use idempotency keys.

## Deployment boundary

Deployment topology, CI/CD, backup/restore objectives and monitoring vendor are deferred. Production deployment is prohibited until explicitly authorized and a separate operational readiness review is complete.
