# PostgreSQL Database Schema Specification

Status: proposed only; no financial migration exists. The implementation-ready design is [the financial implementation blueprint](../implementation-plans/financial-implementation-blueprint.md). [ADR-0012](decisions/ADR-0012-financial-transaction-contracts.md) remains accepted and unchanged; cancellation and event-time mechanics are clarified by proposed (not yet accepted) [ADR-0013](decisions/ADR-0013-financial-cancellation-and-event-time.md). PostgreSQL through Supabase is the system of record. All primary keys use UUIDs; timestamps use `timestamptz`; monetary values use PostgreSQL `numeric` and exact decimal strings at application boundaries—never binary floating point.

## Shared conventions

| Convention | Rule |
| --- | --- |
| Tenant key | Every tenant-owned table has `organization_id uuid not null references organizations(id)`. |
| Branch key | Branch-operational tables use `branch_id uuid not null` with a composite FK `(organization_id, branch_id)` to `branches(organization_id, id)`. Organization-wide tables omit `branch_id`; nullable `branch_id` is reserved only for explicitly documented policy/configuration applicability. |
| Base columns | `id`, `organization_id` where applicable, `created_at`, `created_by`, `updated_at`, `updated_by`; monetary/finalized tables additionally preserve immutable event/audit information. |
| Identity | `auth_user_id uuid` references `auth.users(id)` only for application profiles/memberships; business tables use application IDs. |
| IDs/references | Public-facing human references (invoice numbers) are organization/branch-scoped unique values, not sequential primary keys. |
| Delete | `RESTRICT` financial/audit/history references; soft deactivate/archive configuration/master records; hard delete only transient drafts/expired technical data by approved retention policy. |
| Time | Store instants in UTC; store branch IANA time zone and business-date derivation rules. |
| Privacy | Customer contact identifiers have normalized/search representation only as justified; restrict raw PII access and do not log it. |

## Identity, organization and access

| Table | Key columns / constraints | Relationships and ownership |
| --- | --- | --- |
| `organizations` | `id`; `legal_name`; `display_name`; `status`; `default_currency`; `created_at`; `id` unique | Tenant root. Never cascade-delete business history. |
| `branches` | `id`; `organization_id`; `name`; `code`; `time_zone`; address/contact fields; `status`; `unique (organization_id, code)`; `unique (organization_id, id)` | FK to organizations. `time_zone` required for business-day/calendar. |
| `user_profiles` | `id`; `auth_user_id unique`; display/contact fields; status | Global identity profile; no tenant role here. |
| `organization_memberships` | `id`; `organization_id`; `user_profile_id`; `role`; `status`; `unique (organization_id, user_profile_id)` | Role template and active membership. Owner count guarded by transaction/policy. |
| `membership_branches` | `membership_id`; `organization_id`; `branch_id`; composite PK `(membership_id, branch_id)` | Allowed branch set; organization-wide role may use explicit all-branch capability rather than an ambiguous null row. |
| `role_capabilities` | `role`; `capability`; composite PK | Application-controlled default mapping; custom roles deferred. |
| `organization_onboarding` | `organization_id` PK/FK; `created_by`; nullable composite `branch_id`; `current_step`; `status`; unique partial active setup per owner | Durable resume state. Accepted extension in [ADR-0006](decisions/ADR-0006-resumable-onboarding.md). |
| `audit_logs` | `id`; `organization_id`; optional composite `branch_id`; `actor_auth_user_id`; event/entity identifiers; safe JSON details; timestamp | Existing operational/security evidence table, reused for financial events. Supported application paths append; authenticated users have SELECT-only access, and no trigger prevents privileged database operators from modifying rows. |

**Verified implementation note:** organizations have `default_currency` (currently defaults to INR; uppercase is constrained), services have a currency FK to that organization currency, and appointment-service snapshots store currency but only uppercase-check it. Branches have no independent currency. Branch `time_zone` is text and the onboarding RPC validates it against `pg_timezone_names`; the table itself has no time-zone CHECK constraint. `appointment_services.status` independently records service completion. These facts were verified in the local database; they do not mean a financial proposal below is implemented.

Indexes: `branches(organization_id,status)`, active `organization_memberships(organization_id,user_profile_id)`, `membership_branches(organization_id,branch_id,membership_id)`.

Branch weekly hours are persisted in `branch_business_hours` with a composite organization/branch FK and a unique `(organization_id, branch_id, day_of_week)` key. Closed days have no open/close times; open days require `opens_at < closes_at`. This is the onboarding extension recorded in [ADR-0006](decisions/ADR-0006-resumable-onboarding.md).

## Catalog, staff and schedules

| Table | Key columns / constraints | Relationships |
| --- | --- | --- |
| `service_categories` | `id`; `organization_id`; `name`; `status`; `unique (organization_id, lower(name))` | Organization-wide catalog category. |
| `services` | `id`; `organization_id`; `category_id`; `name`; `default_duration_minutes > 0`; `default_price_amount >= 0`; `currency`; `status`; `unique (organization_id, lower(name))` | Organization-wide service definition; price snapshot used in sales. |
| `branch_services` | `organization_id`; `branch_id`; `service_id`; `is_enabled`; optional branch price/duration override; PK `(branch_id, service_id)` | Branch availability and override; FK must match organization. |
| `staff_profiles` | `id`; `organization_id`; optional `user_profile_id`; display name; status; `unique (organization_id, user_profile_id)` when non-null | A staff record can exist before login identity. |
| `staff_branch_assignments` | `organization_id`; `branch_id`; `staff_id`; active date range; PK/unique active assignment | Maps staff to branch; supports non-user staff. |
| `staff_service_eligibility` | `organization_id`; `staff_id`; `service_id`; optional branch scope; status | Only eligible staff may be assigned unless authorized exception. |
| `staff_schedule_rules` / `staff_schedule_exceptions` | staff/branch, recurrence or time interval, availability state | Scheduling inputs; exclusion constraint/validation prevents invalid overlapping exclusive intervals. |

## Customers and CRM

| Table | Key columns / constraints | Relationships / controls |
| --- | --- | --- |
| `customers` | `id`; `organization_id`; names; normalized phone/email nullable; status; `created_branch_id` nullable | Organization-wide customer identity so future branches can share intentionally. Unique partial indexes on normalized phone/email per organization where non-null; duplicates remain possible if no verified identifier. |
| `customer_branch_profiles` | `organization_id`; `branch_id`; `customer_id`; preferred staff; local notes/flags; PK `(branch_id, customer_id)` | Branch-local operational profile; notes require role restriction. |
| `customer_consents` | `id`; `organization_id`; `customer_id`; channel; purpose; status; evidence/reference; recorded_at/revoked_at | Immutable consent history; current consent derived by latest valid event. |
| `customer_notes` | `id`; `organization_id`; `customer_id`; optional `branch_id`; note_type; content; visibility classification | Structured/service notes; no free access for customer role; retention policy required. |
| `follow_up_tasks` | `id`; `organization_id`; `branch_id`; `customer_id`; owner staff/membership; due_at; status; source | Manual MVP rebooking/follow-up only. |

Indexes: `customers(organization_id, normalized_phone) where normalized_phone is not null`, `customers(organization_id, normalized_email) where ...`, `follow_up_tasks(organization_id,branch_id,status,due_at)`, `customer_notes(organization_id,customer_id,created_at desc)`.

## Scheduling and service delivery

| Table | Key columns / constraints | Relationships / lifecycle |
| --- | --- | --- |
| `appointments` | `id`; `organization_id`; `branch_id`; `customer_id`; `source`; `status`; `scheduled_start_at`; `scheduled_end_at`; `business_date`; cancellation reason; `created_by_membership_id` | Branch-operational parent. Check end > start. Status enum/check: draft, booked, checked_in, in_service, completed, cancelled, no_show. |
| `appointment_services` | `id`; `organization_id`; `branch_id`; `appointment_id`; `service_id`; `staff_id` nullable until assigned; price/duration snapshots; `status`; time interval | One appointment has many services; preserves catalog snapshot. |
| `walk_in_queue_entries` | `id`; `organization_id`; `branch_id`; `appointment_id unique`; priority/status/queued_at | Optional display/order concern; must refer to `appointments.source = walk_in`. |
| `appointment_status_events` | `id`; org/branch/appointment; from/to status; reason; actor; occurred_at | Immutable lifecycle history; status changes transactionally append event. |

Conflict protection: for exclusive staff assignment, enforce through transactional availability query plus PostgreSQL exclusion constraint on a dedicated `staff_booking_slots` table or equivalent range model. Decisions on concurrent service capacity/resources are future scope; no room/machine table is needed for MVP.

Indexes: `(organization_id,branch_id,scheduled_start_at)`, `(organization_id,branch_id,business_date,status)`, active staff time range, `(organization_id,customer_id,scheduled_start_at desc)`.

## Sales, invoices, payments and refunds

Financial scope is service-only and appointment-bound. A walk-in is the same `appointments` record with `source = 'walk_in'`. Product and non-appointment sales are deferred. `customer_id` is derived through the appointment; do not copy it to `sales` as a second source of truth. A finalized sale has one original invoice. A controlled replacement is another immutable document in the same invoice chain and does not create a second sale.

| Table | Key columns / constraints | Rules |
| --- | --- | --- |
| `financial_discount_policies` | `organization_id`; role; max amount/percent; self-approval amount/percent; monotonically increasing `policy_version`; updated_by/at; PK `(organization_id,role)` | Organization-wide policy. Role is checked against the existing role enum; Owner/Admin manage; missing role policy means deny. Checks require nonnegative limits and self ceilings no greater than hard caps. Policy changes are audited and locked/versioned; discounts snapshot applicable actor-role versions. |
| `sales` | `id`; `organization_id`; `branch_id`; required `appointment_id`; `status` draft/finalized; currency `INR`; subtotal/discount/tax/total amounts; `business_date`; `finalized_at`; actor/timestamps | `unique (organization_id,branch_id,appointment_id)`; composite FK to appointment. Draft is resumable and is never deleted. Finalized totals are immutable. The finalization command requires the appointment and every service line to be completed and includes all its service lines. `business_date` is the branch-local date of original invoice finalization. Tax is zero/absent in MVP; no GST claim. No mutable `outstanding_amount`. |
| `sale_lines` | `id`; org/branch/sale; required `appointment_id` and `appointment_service_id`; description/service/staff snapshots; quantity=1; unit snapshot; gross amount; currency | Composite FK `(org,branch,sale_id,appointment_id)` to a unique sale key and `(org,branch,appointment_id,appointment_service_id)` to existing `appointment_services(org,branch,appointment_id,id)`; unique `(org,branch,appointment_service_id)` prevents duplicate settlement. The FK includes appointment ID because that is part of the actual source unique key. |
| `sale_discounts` | `id`; org/branch/sale unique; kind fixed/percentage; input value; approved amount; reason; applied actor/role/policy version; optional approving actor/role/policy version | One discount per sale in MVP; editable only with its draft and immutable after finalization. Percentage is 0–100. Fixed amount cannot exceed subtotal. Unconfigured approval limits mean discounts are denied. |
| `sale_discount_allocations` | org/branch/discount/sale_line; amount | Composite FKs to the same sale; non-negative amounts in INR paise; persisted at finalization. Transaction validation requires allocations to sum exactly to the approved sale discount. Allocation uses proportional largest-remainder rounding with stable tie-break `(line_order, sale_line_id)`. |
| `invoices` | id; org/branch/sale; `invoice_number`; `replaces_invoice_id` nullable; immutable issue/business date and document snapshots | Unique `(organization_id,branch_id,invoice_number)`. One original invoice per sale (`replaces_invoice_id IS NULL`); one successor per prior invoice; replacement FK must remain in the same sale/org/branch. The chain tip is the current document. A replaced/cancelled number is never reused. Reissue requires reason/capability/new number; financial-value changes also require a linked adjustment, while clerical-only reissue preserves exact totals and is audit-linked. |
| `invoice_number_counters` | org/branch PK; `next_number` positive integer | One counter per branch, monotonically allocated from 1 with a row lock inside the invoice transaction. Internal reference is the branch-local decimal sequence (minimum six digits for display; grows as needed); no annual reset or reuse. Failed transactions roll back the counter; committed then cancelled/replaced references remain consumed. |
| `payments` | id; org/branch/sale; method; amount > 0; `business_date`; `recorded_by` | Append-only manual allocations: cash, UPI-recorded, card-recorded, other. `business_date` is branch-local date of receipt recording. Separate from sales/invoices. No gateway state or payment credentials. Amount may not exceed current due under the sale lock. Idempotency is recorded in `financial_idempotency_keys`. |
| `payment_corrections` | org/branch/sale; original payment; replacement payment; event `business_date`; reason; actor/time | Append-only reversal-and-replacement in one transaction. The API must include corrected replacement amount as well as method; the current API omits amount, so correction remains disabled pending confirmation. Disallowed while an approved/paid refund references the original or any pending refund remains. Date is database-derived after locks. |
| `sale_adjustments` | id; org/branch/sale; optional source invoice; type credit_note/debit_correction/cancellation_credit; signed amount; event `business_date`; reason; actor/approver/time; optional reversed-adjustment reference | Append-only post-finalization changes. Credits are negative and debits positive. Proposed ADR-0013 clarifies a full cancellation as `-(sale total + all prior signed adjustments)`, reducing adjusted charge to zero, not writing off only unpaid due. It never releases appointment-service lines. Date is database-derived after locks. |
| `refund_requests` | id; org/branch/sale/payment/credit adjustment; requested amount > 0; reason; requested actor/time | One original payment and one same-sale credit/cancellation adjustment per request. Immutable intent; not evidence that money was paid. Approval reserves unused credit and remaining refundable payment capacity. Event date is server-derived. |
| `refund_request_events` | id; org/branch/refund request; event/status; actor; nullable `approved_amount numeric(19,2)`; event `business_date`; reason; correlation ID; occurred_at | Append-only requested/approved/rejected/withdrawn events; current state is the latest valid event. Amount is present only for approval, positive and no greater than request; under recommended all-or-nothing policy it equals the immutable request amount. Partial-approval policy is unresolved. Requester cannot approve their own refund. Date is server-derived. |
| `refund_payouts` | id; org/branch/refund request/sale/payment/credit-adjustment; amount > 0; manual method; event `business_date`; paid_by/paid_at | Append-only evidence of an operator-confirmed manual payout. Partial and multiple payouts are allowed up to remaining request, linked-adjustment credit, posted sale credit, and effective original-payment capacities. Whether payout actor may equal requester or approver is unresolved; keep payout disabled until approved. A requested/approved refund is not counted as paid until this row commits. No gateway call occurs. Date is database-derived after locks. |
| `financial_idempotency_keys` | org/branch/actor/command/key; request fingerprint; result reference; created_at | Unique `(organization_id,branch_id,actor_auth_user_id,command,key)`. Exact retries return the committed result; same key with a different canonical request conflicts. Persist in the same transaction as the operation. |
| `day_closes` | id; org/branch/business date; created_at; `unique (organization_id,branch_id,business_date)` | Branch-local reconciliation identity, not a lock on future business activity. |
| `day_close_reconciliations` | id; org/branch/day_close/revision; typed totals by tender and category; exception count; acknowledged_by/at; snapshot time | Append-only snapshots. A later acknowledgement adds a revision; it never overwrites prior evidence. Subsequent same-date ledger entries are visible as post-close exceptions until reconciled again. |
| `day_close_reconciliation_lines` | org/branch/reconciliation; metric code; optional manual method; amount `numeric(19,2)`; count | Immutable typed totals for sale/tender/adjustment/refund/due/credit/cancellation metrics; unique metric/method per revision. |
| `day_close_reconciliation_exceptions` | org/branch/reconciliation; event entity type/id; event time/date; affected sale date; safe reason code; amount | Immutable exception references captured by a reconciliation revision; no free-form PII. The financial routine validates the referenced event. |

Financial event dates are proposed to be derived from a single post-lock database `clock_timestamp()` and branch `time_zone`; callers cannot set or backdate them. PostgreSQL `now()` / `transaction_timestamp()` are transaction-start timestamps and can be stale after a lock wait across midnight. Proposed ADR-0013 defines how to acquire/recheck sorted business-date locks. A close request may select a past or current branch-local date but not a future date.

All branch-owned rows carry non-null `organization_id` and `branch_id`. Composite foreign keys constrain every parent/child edge to the same tenant and branch. Financial/history FKs use `ON DELETE RESTRICT`; no finalized row is directly updateable or deletable by application roles. Draft edits are allowed only through authorized transaction commands. RLS is enabled on every new exposed table at creation with explicit least-privilege grants and role/branch policies.

### Financial constraint and transaction boundary summary

- Required composite relationships: `(organization_id,branch_id,appointment_id)` to appointments; `(organization_id,branch_id,appointment_id,appointment_service_id)` to appointment services; sale line to same-sale and same-appointment; discount/allocation parents within the same sale; invoice predecessor in the same sale/org/branch; payment and adjustment in the same sale; refund request to payment and credit adjustment in the same sale; payout to its refund/payment/adjustment; close revision to the same branch/date. Use `ON DELETE RESTRICT` for all financial history.
- Unique guards: one sale per appointment; one sale line per appointment service; one discount per sale; one allocation per discount/line; one original invoice per sale; at most one successor per invoice; invoice number unique per org/branch; one counter per branch; one payment correction per original; one idempotency result per `(org,branch,actor,command,key)`; one day-close root per branch/date and one reconciliation per revision.
- Row checks: amount fields are non-negative/positive according to type and in INR paise for final obligations/tenders; percentage is within 0–100; quantity is exactly one for service lines; sale discount cannot exceed subtotal; payment/refund method is in the documented manual-method enum; hard caps are non-negative and self-approval ceilings cannot exceed them; branch sequence is positive. MVP tax is zero.
- Monetary/RPC boundary: caller-supplied amount and percentage arguments are canonical text, validated before cast to `numeric` to prevent Postgres typmod coercion from silently rounding excess scale. Stored monetary values use `numeric(19,2)` and percentages use `numeric(7,4)`; all authoritative arithmetic remains numeric.
- Cross-row checks: a sale draft/finalization must be for a completed appointment and include every completed appointment-service line. The source line must still be completed and unclaimed while locked. A database transaction/constraint trigger validates sale subtotal/discount/total and allocation sums at finalization; plain `CHECK` constraints cannot enforce these aggregates.
- Balance checks: payment versus due, refund versus approved credit and original payment, correction versus refund state, reservation preservation during debits, and final cancellation/credit amount are checked under row locks inside the transaction. These are aggregate rules and cannot be safely implemented as non-locking application prechecks.
- Open refund decisions: decide whether approval is all-or-nothing (recommended) or may be partial, and whether the payout actor may be the requester/approver. The schema can preserve request and payout evidence either way, but decision/payout commands remain disabled until policy approval. Payout capacity must exclude reservations belonging to other requests while allowing use of the current request's reservation. Requester self-approval is denied with no one-person override.
- Immutability: install database guards so finalized sales, sale lines, finalized discount/allocation rows, invoice documents, payments, corrections, adjustments, refund events/payouts, idempotency results and close revisions reject UPDATE/DELETE. `sales` permits only a validated draft-to-finalized transition; `sale_discounts` can change only while the parent sale is draft. Counter and policy state may be updated only by their narrow transactional commands and must audit/version changes. Corrections append reversing rows; payment correction is blocked after an approved/paid refund references the original payment.
- RLS/grants and database guards provide defense in depth: no browser DML on financial writes; functions that receive UPDATE for drafts or counters must still be blocked by state-aware triggers from modifying finalized history.
- Audit, scoped idempotency result, counter changes and every related business record are in the same transaction. On any failure, all roll back.

## Financial calculations and indexes

- Source service prices retain the operational `numeric(19,4)` snapshot. Convert each service line to INR paise once at sale finalization by PostgreSQL `round(price_snapshot * quantity, 2)` (positive half-paise rounds away from zero); persist final sale amounts as exact `numeric`, scale 2. No JavaScript `number` participates in authoritative calculation.
- Subtotal is the sum of rounded line gross amounts. MVP tax is zero. Total is subtotal minus sale discount plus signed post-finalization adjustments for the current obligation; the immutable original sale total itself never changes.
- Percentage discount amount is `round(subtotal * rate / 100, 2)`. Fixed and percentage discounts are allocated proportionally by line gross; floor allocations to paise, then assign residual paise by descending fractional remainder, ties by line order then UUID. The allocation sum must equal the approved discount exactly and no line net may be negative.
- Define `adjusted_charge = finalized_sale_total + sum(signed_sale_adjustments)` and `raw_balance = adjusted_charge - sum(effective_payments) + sum(completed_refund_payouts)`, where effective payments exclude those reversed by payment correction. `due = max(raw_balance, 0)` and `customer_credit = max(-raw_balance, 0)`; adjusted charge may not fall below zero. Expose due and credit separately; do not silently discard a negative balance or create stored mutable balance fields. Approved refund reserves capacity but does not change due/credit until payout. Customer credit is sale-specific, not a wallet, and cannot move between sales.
- Proposed ADR-0013 clarifies full cancellation: append a negative adjustment equal to the entire current adjusted charge, not just current due. This sets adjusted charge to zero; collected amounts then derive as customer credit. Approval reserves capacity after subtracting existing approved unpaid reservations. A payout is capped by its own remaining approved amount and capacity after subtracting reservations belonging to other requests; its own reservation remains available to fulfill. Lock sale, adjustment, payment, and request state before aggregate checks. Rejection/withdrawal releases unpaid reservations; payout reduces existing customer credit without creating another credit adjustment.
- Zero-adjusted-charge cancellation is unresolved: do not infer a prior cancellation from a zero charge or create a zero-value marker/re-cancellation until the owner selects that lifecycle.
- All invoice allocation, finalization, payment, correction, refund request/approval/payout and close/reconciliation commands acquire transaction-scoped advisory locks for `(organization, branch, affected_business_date)` before inspecting close state. Correction/payout commands lock both the original sale date and the event record date in sorted order. Writes after an acknowledged close are marked/queryable as post-close exceptions for each affected closed date. A close never blocks a legitimate later event.

Indexes include `sales(organization_id,branch_id,business_date,status)`, `sale_lines(organization_id,branch_id,appointment_service_id)` unique, `sale_lines(organization_id,sale_id)`, `invoices(organization_id,branch_id,invoice_number)` unique, `payments(organization_id,branch_id,business_date,method)`, `refund_requests(organization_id,branch_id,payment_id)`, and `day_closes(organization_id,branch_id,business_date)` unique. Parent/tenant FKs and query predicates receive supporting indexes as needed.

## Future inventory, membership, commission and integration domains

These tables are specified for dependency clarity, not MVP migrations.

| Domain | Tables | Key integrity rules |
| --- | --- | --- |
| Inventory | `products`, `suppliers`, `purchase_orders`, `purchase_order_lines`, `stock_locations`, `stock_movements`, `service_consumption_recipes`, `stock_counts` | Stock is derived from append-only movements; each movement has org/branch/location, quantity signed, reason/source and actor. No mutable “current stock” as sole truth. |
| Membership/loyalty | `membership_plans`, `customer_memberships`, `packages`, `package_entitlements`, `redemption_events`, `loyalty_accounts`, `loyalty_events` | Balances are append-only ledgers; every redemption links to sale/line and has idempotency/void policy. Cross-branch eligibility explicit. |
| Commissions | `commission_plans`, `commission_rules`, `commission_entries`, `commission_adjustments`, `payout_batches` | Entries calculate from immutable sale-line snapshots; void/correction produces reversing entries, not mutation. |
| Notifications/integrations | `integration_connections`, `notification_templates`, `notification_outbox`, `delivery_attempts`, `webhook_receipts` | Store provider id/event id unique per connection; encrypted secrets outside normal table visibility; callbacks idempotent and tenant-bound. |
| AI | `ai_assist_requests`, `ai_assist_actions`, `ai_evaluation_records` | Minimal references to authorized source entities, model/version, consent/basis, outcome and human override; avoid raw conversation retention by default. |

## Audit and outbox

| Table | Purpose |
| --- | --- |
| `audit_logs` (existing) | Reuse the deployed audit table: organization/optional branch, `auth.uid()` actor, event/entity IDs, correlation ID, safe JSON details, created_at. Existing authenticated access is SELECT-only with Owner/Admin SELECT RLS; current operational RPCs append rows. Add a reviewed guard rejecting UPDATE/DELETE/TRUNCATE by privileged runtime roles before financial writes to enforce ADR-0005 at the application database boundary; superuser/database-owner actions cannot be made tamper-proof. Financial RPC transactions add allowlisted reason and safe before/after summaries in `details`; no duplicate generic `audit_events` table. Financial writes and their audit row commit or roll back together. |
| `outbox_events` | Transactionally created server work record for future integrations/derived work; org/branch, event type/version, entity reference, idempotency key, state, attempts and safe payload reference. |

## RLS strategy

The operational dashboard's current staff-availability summary is implemented by the branch-scoped aggregate documented in [ADR-0011](decisions/ADR-0011-branch-staff-availability-aggregate.md); appointment records remain protected by their existing RLS policies. Daily-close reconciliation is finance-only and follows [ADR-0012](decisions/ADR-0012-financial-transaction-contracts.md).

1. Enable RLS on every application table in exposed schemas. Prefer application tables in a controlled schema; expose only deliberate APIs.
2. Each policy first restricts `organization_id` to an active membership for `(select auth.uid())`; branch tables additionally require allowed branch membership or an organization-wide capability.
3. `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies are separate; `UPDATE` includes both `USING` and `WITH CHECK`. RLS predicates verify tenant/branch columns cannot be reassigned across scope.
4. App service use cases still authorize capabilities. RLS is not used to encode every business transition or financial rule.
5. Views use `security_invoker = true` where applicable; avoid `SECURITY DEFINER`. If an exception is justified, place function in a non-exposed schema, restrict execute grants, set a safe search path, validate actor/tenant and document it in a new ADR.
6. Service/secret key access is server-only for narrowly defined administrative/background operations; never pass a user JWT with it expecting a bypass. Background jobs carry org/branch scope and use controlled server access.
7. Financial writes use narrow actor-checked transaction routines because the web Data API calls cannot make a sequence of writes atomic. Do not grant browser roles direct writes to finalized tables. If a hardened `SECURITY DEFINER` routine is required to preserve that boundary, follow ADR-0012's non-exposed schema, least-privilege owner, pinned search path, explicit `auth.uid()`/tenant checks, and negative RLS/authorization tests; do not change existing operational policies.

## Migration strategy

- Create migrations only after specification approval, one coherent domain boundary at a time.
- Each migration defines keys, constraints, indexes, RLS enablement, grants/policies and corresponding database tests together.
- Use additive, backward-compatible expand/migrate/contract changes for deployed schemas. Data backfills are idempotent, observable and reversible where practical.
- Never edit applied migrations. Use a new migration and a new ADR for consequential model changes.
