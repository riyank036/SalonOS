# Security Architecture

Status: proposed. Security controls are required before feature implementation, not after UI completion. Current implementation evidence is in the [financial implementation blueprint](../implementation-plans/financial-implementation-blueprint.md); the financial items here remain unimplemented.

## Security objectives

1. Prevent cross-organization and unassigned-branch access.
2. Protect customer PII, operational notes and commercial data.
3. Make financially material changes attributable, transactionally correct and reviewable.
4. Safely process future integrations and AI assistance without granting them broad tenant access.

## Defense in depth

```text
Browser UX restriction (not trusted)
  -> authenticated server session
  -> application capability + org + branch + resource check
  -> validated command / transaction boundary
  -> PostgreSQL RLS + FK/constraint boundary
  -> immutable audit / outbox evidence
```

## Authorization and tenant isolation

- Resolve `auth.uid()` to active `user_profiles` and `organization_memberships`; never authorize using browser fields or editable `user_metadata`.
- Require explicit organization and branch selection only as request routing. Compare them with membership/resource scope server-side.
- Use `organization_id` on every tenant record and composite organization/branch foreign keys to prevent accidental cross-tenant parent relationships.
- Apply PostgreSQL Row Level Security (RLS) to all exposed application tables. Query/write policies must use active membership/branch assignment checks, not merely `TO authenticated`.
- Row-level policies are a safeguard, not a replacement for server capability checks, domain invariants or approval thresholds.
- Do not expose service/secret keys, privileged database credentials or signed internal context to clients.

## Sensitive data handling

| Data category | Handling |
| --- | --- |
| Auth secrets, API keys, service keys | Environment/approved secret storage only; server-only; never logs/client bundles/repository. |
| Customer identifiers/contact details | Collect minimum needed; restrict search/read/export by role; redact from diagnostics; define retention/deletion process before production. |
| Customer service notes/forms | Classify as sensitive operational data; role/branch scope, audit access, encrypted transport/storage provided by approved platform. |
| Payments | MVP records only manual method/allocation metadata; never store card PAN/CVV or raw provider credentials. |
| Tax/financial records | Restrict modification; preserve records and corrections; retention/legal policy remains unresolved. |
| AI inputs/outputs | Minimize data, use authorized entity references, avoid raw retention by default, evaluate provider/data processing agreement before use. |

## Financial integrity controls

- Centralize sale/invoice/payment/correction logic in server application services.
- Follow [ADR-0012](decisions/ADR-0012-financial-transaction-contracts.md): one appointment-bound sale; explicit source-line FK and database uniqueness; immutable invoice chain; separate manual payments; derived due; discounts allocated exactly to immutable service lines; append-only correction/refund evidence; and branch-local close revisions. The full-cancellation basis and post-lock event-clock proposal in [ADR-0013](decisions/ADR-0013-financial-cancellation-and-event-time.md) is not accepted yet; do not implement it as though accepted.
- Use one database transaction per financial command. Lock appointment/source service rows for sale creation/finalization, the sale for balance changes, payment rows in stable order for refunds, invoice-counter row for numbering, and all affected branch-date advisory keys in ascending order. Capture event time after locks. Retry serialization/deadlock failures with the same scoped idempotency key and canonical fingerprint. Full lock sequence is in the blueprint.
- Decimal-safe arithmetic only. PostgreSQL `numeric` is authoritative; the server rejects malformed precision/range and recomputes from trusted appointment snapshots. Never use JavaScript binary floating point for monetary arithmetic. Reject overpayments; reserve approved unpaid refunds and enforce payout caps under locks.
- Finalized sale/invoice/payment documents are immutable. Use linked append-only credit/debit adjustments, payment reversal/replacement, refund request events, and payout records with actor and reason. A cancelled sale never frees its completed service lines for another sale.
- Write the existing `public.audit_logs` row and idempotency result in the same transaction as the financial operation. Existing authenticated access is SELECT-only, with Owner/Admin SELECT RLS. It has no UPDATE/DELETE protection trigger and the privileged `service_role` has broad grants; ADR-0005 append-only behavior is therefore not database-enforced against privileged runtime roles. No current source/migration UPDATE/DELETE/TRUNCATE uses were found. Add and test a guard rejecting UPDATE/DELETE/TRUNCATE before finance writes; retain append-only application semantics and do not claim protection from superuser/database-owner actions. Record actor, organization/branch, operation/entity, correlation ID and safe before/after summary. Keep required bounded reason on the linked financial record; do not copy free-form customer/contact/payment text into JSON audit details. Never store payment secrets, PAN/CVV or provider payloads.
- Financial reads and writes require named server capabilities plus resource scope; RLS and composite tenant/branch FKs independently enforce data boundaries. Receptionists can perform permitted draft checkout and tender collection only; stylists, customers, and inventory managers have no MVP financial access.
- Refund requester and approver must be different authenticated users, with no sole-user override. Approval amount semantics and payout-actor overlap are unresolved; do not expose refund-decision or payout commands until the owner approves those rules. A payout records a human-confirmed manual movement only.
- Extend both the TypeScript `Capability`/role map and DB `role_capabilities` seed for financial commands. `requireCapability` is a server precheck only; each database command again resolves `auth.uid()`, active membership, role capability and branch assignment using the current helpers. Client tenant/branch values remain untrusted selectors.

## RLS policy requirements

- Enable RLS at table creation. Explicit grants are least privilege.
- Financial tables have explicit policies by table and operation. Owner/Admin are organization-scoped; Branch Manager and Receptionist are limited to assigned branch rows and their documented capabilities. Stylist/Therapist, Inventory Manager, and Customer receive no financial rows or direct writes in MVP. No browser role receives direct write grants for finalized documents.
- Preserve the current `audit_logs` Owner/Admin policy. The current table also has `branch_id` and correlation/entity columns suitable for finance, but only Owner/Admin reads exist. If Branch Manager financial-audit reads are implemented, add a separate narrowly scoped policy limited to allowlisted financial events and assigned branches; do not broaden existing audit access. Grant audit INSERT only to a non-login `financial_executor` used as the owner of authenticated, actor-checked financial routines; its RLS insert policy checks `actor_auth_user_id = auth.uid()`, active membership, branch access, and a `financial.*` event allowlist. Authenticated clients have no direct audit insert/update/delete grants. Audit writes are made by the reviewed financial transaction boundary, not client inserts. Add a reviewed UPDATE/DELETE/TRUNCATE guard before financial writes to enforce ADR-0005 append-only behavior for privileged runtime roles; the existing application has no mutation path to preserve.
- Policies scope `SELECT`, `INSERT`, `UPDATE` and `DELETE` independently. Update includes `USING` and `WITH CHECK`.
- Place performance-sensitive membership checks in stable helper/view patterns only after review; verify `EXPLAIN` and RLS behavior with representative data.
- The initial financial MVP has no asynchronous money-moving jobs or payment webhooks: all financial commands are authenticated user actions. If a future job is approved, use a server-created tenant-bound job record, a distinct attributable service actor, the same transactional invariants, and idempotency; revalidate the referenced organization/branch/resource and never impersonate `auth.uid()` or trust provider-supplied tenant IDs. Any future webhook must verify signature, freshness/replay, and provider event uniqueness before processing.
- Views use `security_invoker` where supported. Existing operational mutations use authenticated, actor-checked `SECURITY DEFINER` functions with pinned `search_path=''`. Financial multi-row transactions may use narrow routines because direct client writes are revoked and separate PostgREST calls are not atomic. Any financial executor must be non-login, `NOBYPASSRLS`, not the table owner, have only required table DML, use fully qualified names and pinned empty search path, derive `auth.uid()`, repeat tenant/branch/capability/resource checks and be covered by negative RLS tests. Expose only reviewed wrappers and grant execute to authenticated. Do not let a `service_role` key become the financial command actor or function owner. ADR-0012 documents the exception; existing operational policies remain unchanged.
- The dashboard staff-availability aggregate is the reviewed exception in [ADR-0011](decisions/ADR-0011-branch-staff-availability-aggregate.md): its privileged implementation stays in the unexposed `private` schema, checks actor and branch scope, and returns counts only through an authenticated invoker-rights wrapper.
- Storage policy mirrors database ownership and uses object-key plus metadata validation; no Storage bucket is public by default.

## Web and API protections

- Cookie/session security follows current Supabase SSR guidance; server validates identity before sensitive data use.
- CSRF posture is reviewed for every cookie-authenticated mutation; origin checks and framework protections are not assumed without verification.
- Validate request shape/size/content type; rate-limit login, search, public booking and webhook routes after infrastructure choice.
- Return generic authorization/not-found responses where necessary to avoid resource enumeration.
- Treat uploaded files, URLs, text and competitor/source content as untrusted; do not execute or follow embedded instructions.

## Webhooks, jobs and integrations

- Verify signature, timestamp, nonce/event ID and provider connection before processing; deduplicate delivery IDs.
- Keep integration secrets in secret storage; bind connection to one organization, and resolve branch only through validated configuration/data.
- Run background work under an explicit tenant context, with idempotency and audit/outbox records. No job has unrestricted cross-tenant access by default.
- Message sending requires recorded purpose/channel consent, opt-out enforcement, template/policy validation and a human-operable failure queue.

## AI controls

- No autonomous durable mutation in initial AI work. AI drafts/advises using server-fetched scoped facts.
- Do not pass broad customer datasets, unrestricted financial records or secret-bearing config to an AI provider.
- Track model/provider/version, authorized source references, action/draft outcome and human override. Do not treat model output as authoritative data.
- Require evaluation for English, Hindi and Gujarati conversation behavior before customer exposure; language support does not imply UI localization.

## Security verification gates

1. RLS/integration tests demonstrate cross-organization and cross-branch denial for every new tenant table.
2. Negative authorization tests prove UI-hidden actions still fail on server.
3. Financial tests prove duplicate submission, partial failure and correction paths preserve balance/audit invariants.
4. Secret scanning, dependency review and environment validation pass in CI before production readiness.
5. Threat model review is required before public booking, file uploads, payment provider, messaging, AI or any new privileged function.
6. Financial database tests cover concurrent appointment-service settlement, invoice counter rollback/no reuse, simultaneous payment/refund limits, discount policy and largest-remainder allocation, request-versus-payout states, immutable replacement chains, and post-close reconciliation exceptions across at least two organizations and branches.

## Open security decisions

- Data retention/deletion policy and backup restore objectives.
- Exact session expiry/revocation and MFA policy.
- Legal/tax record retention and GST rules.
- Provider choices and compliance contracts for payment, WhatsApp, AI, email/SMS and error monitoring.
- Hosting/WAF/rate-limit/incident-response configuration.
