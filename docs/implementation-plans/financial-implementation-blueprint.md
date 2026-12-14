# Financial Implementation Blueprint

**Status:** Technical blueprint for review; no financial implementation exists. This document does not itself amend accepted [ADR-0005](../architecture/decisions/ADR-0005-financial-records-and-audit.md) or [ADR-0012](../architecture/decisions/ADR-0012-financial-transaction-contracts.md). The cancellation and event-time clarifications below are proposed in [ADR-0013](../architecture/decisions/ADR-0013-financial-cancellation-and-event-time.md) and require acceptance before those behaviors are implemented.

## 1. Evidence and current-state boundary

This blueprint distinguishes observed implementation from proposals. Database verification was against the local Supabase/PostgreSQL container only; no production project/data was used.

| Area | Verified current state | Financial implementation status |
| --- | --- | --- |
| Organization/currency | `organizations.default_currency char(3) NOT NULL DEFAULT 'INR'`; only uppercase is checked. `(id, default_currency)` is unique. | No financial schema. MVP commands must reject any organization currency other than INR. |
| Branch/time zone | `branches.time_zone text NOT NULL`; `save_initial_branch` checks the value against `pg_catalog.pg_timezone_names`. The table has no IANA-zone CHECK constraint. Branches do not have a currency column. | Use organization currency for every branch. Lock/read the branch zone when assigning a financial business date; store the derived date permanently on each event. |
| Service currency/prices | `services.currency char(3)` has an organization-currency composite FK. Service prices and branch overrides are `numeric(19,4)`. | Existing values can seed a financial snapshot, but do not determine an invoice amount using JavaScript floating point. |
| Appointment | `appointments` has PK `id`, unique `(organization_id, branch_id, id)`, branch/customer composite FKs, and parent status. | No sale relation yet. |
| Appointment service | `appointment_services` has `status` (`scheduled`, `in_service`, `completed`, `cancelled`, `no_show`), `line_order smallint` with per-appointment unique order, `price_amount_snapshot numeric(19,4)`, `currency char(3)`, and unique `(organization_id, branch_id, appointment_id, id)`. `staff_id` is nullable only for a checked-in walk-in awaiting assignment. | This is the source of each sale line and stable display/allocation order. Its `currency` is uppercase-checked but is not FK-bound to the organization currency. Validate it at sale creation/finalization. |
| Service completion | `complete_appointment_service` locks the appointment and target service row, completes the line, and sets parent appointment status to `completed` only when no other line remains incomplete. Application roles have no direct appointment/service DML grants. | Financial routines must lock the same parent then all ordered source lines and re-check parent and every line status before finalizing. |
| Walk-ins | `appointments.source` allows `reception` or `walk_in`; `walk_in_queue_entries` references an appointment. Queue/service completion updates the shared appointment lifecycle. | Use the exact same appointment-bound sale path; no separate walk-in financial source/table. |
| Authentication/RBAC | Roles are `organization_owner`, `organization_admin`, `branch_manager`, `receptionist`, `stylist_therapist`, `inventory_manager`, `customer`. `role_capabilities` is in PostgreSQL; TypeScript `Capability`/`roleCapabilities` are in `permissions.ts`. `requireCapability` resolves the current role capability; tenant context derives user/membership and uses cookies only as selectors. Database routines independently check `auth.uid()`, membership, capability and branch access. | No financial capability is currently implemented in TypeScript or seeded in `role_capabilities`. Add both from the accepted role matrix in the financial migration/source stage. |
| RLS/write pattern | Relevant operational tables have RLS enabled. `authenticated` has `SELECT` but no direct `INSERT/UPDATE/DELETE` on appointments and service lines; writes use authenticated, actor-checked `SECURITY DEFINER` RPCs with pinned empty `search_path`. | Financial tables also need RLS, least-privilege reads, no direct browser writes, and one atomic command boundary per mutation. |
| Audit | `public.audit_logs` exists with org, nullable branch, actor, event/entity, correlation UUID, JSON-object `details`, and `created_at`. Authenticated users have SELECT only; current SELECT policy is Owner/Admin. Operational appointment triggers/functions append audit rows. No trigger prevents UPDATE/DELETE/TRUNCATE by privileged roles; service-role grants are broad. No current migration/source UPDATE/DELETE/TRUNCATE statements reference this table. | Reuse this table, but ADR-0005 append-only audit semantics are not database-enforced against privileged runtime roles. Add a guard rejecting UPDATE/DELETE/TRUNCATE (subject to review) before financial writes, keep application DML insert-only, and test the guard using a local privileged runtime role. No finance tables, RPCs, triggers, or financial-named routines exist in the local catalog. Branch Manager financial audit access needs a new narrow additive policy if retained in the role contract. |
| Financial database | Local catalog query returned zero public tables matching financial/sale/invoice/payment/refund/day-close names and zero matching public/private routines. Applied migrations end at `20261205001200_operational_dashboard.sql`. | All financial structures described in this document are new proposals, not existing implementation. |

### Repository evidence inspected

Read `AGENTS.md`, README, accepted ADR-0005 and ADR-0012, PRD, user roles/flows/backlog, database/API/security/system architecture, current financial plan and project progress; inspected migrations `20261204000100` through `20261205001200`, relevant application actions/queries, shared authorization, and local PostgreSQL catalog constraints, indexes, policies, grants, and routine metadata.

## 2. Contract findings and decision status

### Accepted rules kept intact

- Service-only sales are tied to one completed appointment; walk-ins are appointments. One sale per appointment and one settlement per source service line. A later cancellation never releases that source line.
- Final sale, invoice, payment, adjustment, refund, and audit history is immutable/append-only; corrections add linked records.
- Payments are separate manual cash, UPI-recorded, card-recorded, or other entries. They are not gateway confirmations. No overpayment, currency conversion, GST calculation/claim, provider payout, product sale, or non-appointment sale is in MVP.
- INR uses PostgreSQL `numeric` and decimal strings at application boundaries. No JavaScript `number` is authoritative.
- Requester cannot approve their own refund. This blueprint adopts the user's explicit instruction that self-approval is always denied in MVP; there is no one-person-organization override.
- Branch-local daily close is a reconciliation, not a write lock. Earlier revisions stay immutable; later valid activity remains recordable and is visible as a post-close exception until a new revision acknowledges it.

### Material ambiguities and recommendations

1. **Cancellation basis:** ADR-0012 says cancellation is a “full credit against the remaining obligation,” which could be misread as crediting only the unpaid due. That contradicts the explicit requirement that a full cancellation reduces the adjusted charge to zero. Proposed interpretation: credit the entire current adjusted charge (`sale total + all prior signed adjustments`), not current due. This turns already collected funds into sale-level customer credit, bounded by actual effective payments and any linked refund eligibility. ADR-0013 proposes this clarification; do not implement cancellation before its acceptance.
2. **Payment correction input:** API specification names only `replacementMethod` and `reason`. That cannot correct an erroneous amount. Proposed command adds `replacementAmount` (positive INR decimal) and appends a full reversal plus replacement in one transaction. A correction is accounting history only, never an assertion that money moved. This command contract needs confirmation in ADR-0013/API review before correction is implemented.
3. **Event time:** `now()` and `transaction_timestamp()` are fixed at transaction start in PostgreSQL, so a transaction waiting on locks across midnight can receive a stale local business date. Proposed policy: after resource and date locks are held, capture one database `clock_timestamp()` as `event_at`, use it for the event/audit time, and derive `business_date = (event_at AT TIME ZONE branch.time_zone)::date`. If lock wait crosses a date boundary, acquire the newly required later date lock in ascending order and recapture; repeat until stable. This is a technical clarification in proposed ADR-0013.
4. **Timezone integrity:** onboarding validates against `pg_timezone_names`, but the table itself does not enforce valid IANA names. The financial function must reject an invalid zone if encountered and hold a branch row `FOR SHARE` while deriving the date. Stored event dates never get recomputed if an authorized future timezone change occurs; the changed zone applies to new events only. A branch-zone update must be audited and should not run inside a financial command.
5. **Currency:** branch currency is not stored; branches inherit organization currency. `organizations.default_currency` and `services.currency` exist, and services are FK-bound to the organization currency. Appointment-service currency exists but is only uppercase-checked. A financial command must lock/read the organization and verify its currency is `INR`, verify every source line's currency equals that organization currency and `INR`, then persist `currency='INR'`. No extra currency column is needed. Do not claim other-currency support.
6. **Refund self-approval:** ADR-0012 left a possible one-person exception open. This task explicitly prohibits that override; requester and approver must differ, including in a one-person organization. ADR-0012 remains unchanged.
7. **Discount policy:** no global amount/percent defaults. The schema and policy editor may exist before a salon configures limits, but any nonzero discount must fail closed until valid organization/role values are set. Test-only values remain fixtures and must not seed production.
8. **Discount reason:** no existing policy settles content/length. Recommendation for review: require trimmed nonblank text up to 300 characters (the existing operational reason ceiling), reject control characters, and warn users not to include contact/payment details. This is a recommendation, not an approved rule. Keep discount application disabled until the owner accepts validation/content rules.
9. **Refund payout actor:** the requester and approver must differ. ADR-0012 does not state whether the payout actor can be the requester, approver, or either. This is an unresolved separation-of-duty decision; do not enable the payout command until approved. The implementation must not add a requester self-approval exception.
10. **Refund approval amount:** the API accepts approve/reject but does not say whether an approver may approve less than requested. Recommended MVP contract: approval is all-or-nothing for the requested amount; partial payouts remain allowed. If capacity is insufficient at approval, reject and require a new request for a lower amount. This recommendation requires owner approval before enabling refund decisions.

## 3. Appointment-to-sale integrity

### Actual completion guarantee

Completion is per `appointment_services.status`, not inferred solely from the parent. Existing `complete_appointment_service` updates a single service row and updates parent `appointments.status='completed'` only after every other line is completed. The financial command must require **both** parent status `completed` and every appointment service status `completed`; this rejects inconsistent/legacy rows. It also requires at least one source line. `cancelled` and `no_show` services cannot be sold.

### Required keys and race guards

Keep tenant/branch/appointment values on financial children so PostgreSQL can prove equal scope:

```text
sales
  UNIQUE (organization_id, branch_id, appointment_id)
  UNIQUE (organization_id, branch_id, id, appointment_id)
  FK (organization_id, branch_id, appointment_id)
    -> appointments (organization_id, branch_id, id) ON DELETE RESTRICT

sale_lines
  UNIQUE (organization_id, branch_id, appointment_service_id)
  UNIQUE (organization_id, branch_id, sale_id, id)
  FK (organization_id, branch_id, sale_id, appointment_id)
    -> sales (organization_id, branch_id, id, appointment_id) ON DELETE RESTRICT
  FK (organization_id, branch_id, appointment_id, appointment_service_id)
    -> appointment_services (organization_id, branch_id, appointment_id, id)
      ON DELETE RESTRICT
```

The extra `appointment_id` column on `sale_lines` is intentional: the existing source table has a unique key including `appointment_id`; a proposed FK on only `(organization_id, branch_id, id)` would not target an existing unique key and would fail migration validation. The two composite FKs also prove the service line belongs to the same appointment as the sale. The separate unique key on `(organization_id, branch_id, appointment_service_id)` prevents the same service line being claimed in any second sale, including a draft.

### Transaction check

`financial_create_or_resume_sale_draft` and `financial_finalize_sale` derive org/branch from verified membership/scope; client IDs are selectors only. Lock order: appointment `FOR UPDATE`, then its `appointment_services` rows `FOR UPDATE ORDER BY line_order,id`, then sale and sale lines. Verify service count is at least one, parent is `completed`, every line is `completed`, source branch/org match, and currency matches. Draft creation inserts one `sales` row plus one source-linked `sale_lines` row per source line in the same transaction. A concurrent creator serializes on the appointment; the unique sale-per-appointment constraint remains the final guard. Finalization repeats every test and revalidates the exact line set/amounts before committing. A unique source claim plus source row locks prevents concurrent settlement even if two callers try different sale IDs.

Only the existing appointment/walk-in routines can change delivery status for authenticated clients; they lock the parent appointment. Finalization takes that same parent lock, so service completion and sale finalization serialize. Do not grant direct DML on operational appointment tables to financial code's browser actor.

## 4. Balance, cancellation, credit, and refunds

### Sign convention and formula

- Sale total is nonnegative; MVP tax is zero.
- Sale adjustments are signed: credit/cancellation is negative; debit correction is positive. A reversal is a new row with the opposite sign and a link to the adjustment it reverses.
- A payment is a positive receipt. It is effective unless it is the old payment in an accepted correction chain. A correction replacement is itself effective unless corrected later.
- A completed payout is positive money returned and increases `raw_balance` toward zero.
- Refund approval is a reservation only and changes no balance. Pending request, rejected request, and withdrawn request also change no balance.

```text
adjusted_charge = finalized_sale_total + SUM(signed_sale_adjustments)
effective_payments = SUM(payment amounts not reversed by payment_corrections)
raw_balance = adjusted_charge - effective_payments + SUM(completed_refund_payouts)
due = MAX(raw_balance, 0)
posted_sale_customer_credit = MAX(-raw_balance, 0)
```

Enforce `adjusted_charge >= 0`. `posted_sale_customer_credit` is a liability/credit associated with this sale and its source adjustment/payment evidence; it is not a wallet, stored-value account, transferable amount, or balance available to another sale. Keep it derived; no mutable sale `due`/`credit` columns.

### Numerical examples

All amounts are INR. Examples assume no tax and no earlier events unless shown.

| Case | Inputs | Result |
| --- | --- | --- |
| Unpaid finalized sale | Sale ₹1,000; adjustments ₹0; payments ₹0; payouts ₹0 | Raw ₹1,000; due ₹1,000; credit ₹0. |
| Fully paid | Sale ₹1,000; payment ₹1,000 | Raw ₹0; due ₹0; credit ₹0. |
| Partially paid | Sale ₹1,000; payment ₹400 | Raw ₹600; due ₹600; credit ₹0. |
| Partial credit adjustment | Sale ₹1,000; payment ₹600; credit adjustment −₹200 | Adjusted charge ₹800; raw ₹200; due ₹200; credit ₹0. The adjustment does not imply a cash refund while a balance remains due. |
| Full cancellation after partial payment | Sale ₹1,000; payment ₹600; full cancellation adjustment −₹1,000 | Adjusted charge ₹0; raw −₹600; due ₹0; credit ₹600, subject to original-payment and adjustment limits. A −₹400 write-off of due would incorrectly yield zero credit and lose collected funds. |
| Full cancellation after full payment | Sale ₹1,000; payment ₹1,000; cancellation adjustment −₹1,000 | Raw −₹1,000; due ₹0; credit ₹1,000, subject to refund eligibility. |
| Approved refund, no payout | Sale ₹1,000; payment ₹1,000; cancellation −₹1,000; approved request ₹300; payouts ₹0 | Raw −₹1,000; posted credit ₹1,000; reserved credit ₹300; currently unreserved credit capacity ₹700. Approval alone does not reduce the balance. |
| Partial payout | Previous case; confirmed payout ₹200 | Raw −₹800; posted credit ₹800; request has ₹100 unpaid reservation; unreserved sale credit remains ₹700. Original payment capacity also subtracts paid ₹200 and reserved ₹100. |
| Payout using a fully reserved balance | Sale ₹1,000; payment ₹1,000; cancellation −₹1,000; one approved request ₹1,000; payout ₹600 | Posted credit falls from ₹1,000 to ₹400; that request has ₹400 remaining reservation. Unreserved sale credit stays ₹0, but the same request may pay the remaining ₹400 because its own reservation is included in its available capacity; reservations belonging to other requests remain excluded. |
| Corrected payment | Sale ₹1,000; original payment ₹600 reversed and replacement payment ₹550 | Effective payment ₹550; raw ₹450; due ₹450; credit ₹0. No cash movement is implied by correction. |
| Multiple adjustments/payments | Sale ₹1,500; adjustments −₹400 and +₹50; payments ₹700 and ₹600; confirmed payout ₹100 | Adjusted charge ₹1,150; raw ₹1,150−₹1,300+₹100 = −₹50; due ₹0; credit ₹50. The payout is valid only if prior credit/adjustment/payment capacities support it. |

### Full cancellation amount (clarification required)

Under the proposed ADR-0013 clarification, with the sale row locked:

```text
pre_cancel_adjusted_charge = sale.total + SUM(all prior signed sale adjustments)
full_cancellation_adjustment = -pre_cancel_adjusted_charge
```

For a positive pre-cancel adjusted charge, append its negative to set adjusted charge to zero, regardless of how much was paid. It does **not** refund the entire adjustment automatically: the derived formula determines due or customer credit from actual effective payments and prior payouts. The refund workflow separately gates payout. Source appointment service lines stay settled forever. **Unresolved edge case:** if adjusted charge is already zero (a zero-priced completed appointment, prior credits, or a previous cancellation), the contract does not say whether to reject cancellation, append a zero-value cancellation marker, or permit a later re-cancellation after a reversing adjustment. Fail closed on that command until the owner selects the lifecycle; do not label every zero balance as already canceled.

A correction to a cancellation must be linked and append-only. Whether it can be followed by another full cancellation, including after a payout against the prior credit, remains part of that same unresolved lifecycle decision; no second cancellation or zero-value marker should be generated until policy is approved.

### Refund reservations and limits

For the sale, selected credit adjustment, original payment, and relevant requests, all locked in the transaction:

```text
request_remaining = approved_amount - SUM(payouts on request)
reserved_for_other_requests_on_adjustment = SUM(approved unpaid reservation remainder
  linked to this adjustment, excluding this request)
reserved_for_other_requests_on_sale = SUM(approved unpaid reservation remainder
  on this sale, excluding this request)
reserved_for_other_requests_on_payment = SUM(approved unpaid reservation remainder
  linked to this payment, excluding this request)
adjustment_available_to_this_request = max(0,
  abs(credit_adjustment_amount)
  - linked reversals/debits
  - payouts against that adjustment
  - reserved_for_other_requests_on_adjustment)
sale_credit_available_to_this_request = max(0,
  posted_sale_customer_credit
  - reserved_for_other_requests_on_sale)
payment_available_to_this_request = max(0,
  effective original payment amount
  - payouts against payment
  - reserved_for_other_requests_on_payment)
new payout <= min(request_remaining,
  adjustment_available_to_this_request,
  sale_credit_available_to_this_request,
  payment_available_to_this_request)
```

For display and approval, `reserved_credit_total` is the sum of approved unpaid reservation remainders, and `unreserved_sale_credit = max(posted_sale_customer_credit - reserved_credit_total, 0)`. Payout excludes the current request's own reservation from the “reserved by others” amounts; otherwise a request reserving all available credit could never be paid. These are aggregate rules; `CHECK` constraints cannot enforce them. A partial payout reduces posted credit and the current request's reservation remainder by the same amount. Rejection/withdrawal releases only unpaid reserved amounts; historical paid amounts stay. A pending request does not reserve until approval. Request creation validates current capacity but does not reserve; approval rechecks and reserves atomically. Approving concurrent requests is serialized and re-evaluates every capacity. No reservation can be transferred to another sale or payment. A request must link one same-sale negative credit/cancellation adjustment and one same-sale original effective payment. A debit adjustment or other operation that would reduce posted sale credit below existing approved reservations must fail until reservations are released; do not silently invalidate a reservation.

Refund states are append-only events (`requested`, `approved`, `rejected`, `withdrawn`); payout state (`none`, `partial`, `paid`) is derived from payout totals. Approve/reject is one decision only. Requester may withdraw; an authorized manager may withdraw an unpaid remainder with a reason. Withdrawal after partial payout closes the remaining unpaid part and does not reverse the payout. Payout is allowed only for an approved, non-withdrawn request and only after an operator confirms a manual cash/UPI-recorded/card-recorded/other payment-out. Requester and approver must differ. **Unresolved separation-of-duty question:** may the payout actor be the requester, the approver, or either? Do not enable payout until the owner approves the overlap policy. **Unresolved approval-amount question:** the proposed API has approve/reject only; recommended MVP behavior is approve the full request or reject it, while allowing partial payouts after approval. No approval event/payout command should be enabled until this is confirmed. No one-person override may permit requester self-approval.

## 5. Monetary values and discounts

### Exact money representation

- Keep existing service source snapshot at `numeric(19,4)`. Finalize each service-line gross as `round(price_amount_snapshot * 1, 2)` in PostgreSQL `numeric`; PostgreSQL rounds exact positive half-paise ties away from zero.
- Persist all financial totals/tenders/refunds/adjustments/allocations as `numeric(19,2)` with nonnegative/positive checks appropriate to the field. All financial RPC amount inputs are `text`, not scale-constrained `numeric` parameters: validate canonical paise text `^(0|[1-9][0-9]{0,16})\.[0-9]{2}$` before casting, so a direct RPC call cannot have excess precision silently rounded by argument coercion. Reject signs, exponent notation, commas, whitespace, leading zeroes, and out-of-range values. Application/API boundaries use the same canonical format.
- Percentage is exact `numeric(7,4)` in 0–100.0000 (technical precision proposal; accept or adjust before API freeze). Accept it as text using canonical four-place format `^(0|[1-9][0-9]{0,2})\.[0-9]{4}$`, then cast and range-check. Calculation: `discount = round(subtotal * percent / 100, 2)` using PostgreSQL numeric. A fixed amount must already be exact paise; reject negative, > subtotal, or > configured caps.
- Select policy by verified organization plus the actor's active membership role; never accept role or organization from the browser as authority. Missing policy for either applicable role fails closed. At apply, the applying role's amount and effective-percent hard caps both apply. Self-approval is allowed only within both self ceilings. Above either self ceiling requires a different actor with `financial.discount.approve`. **Proposed policy interpretation requiring owner approval:** the independent approver's active-role hard caps must also cover the same amount and effective percent; above either applicable hard cap rejects. Lock the applicable role-policy rows in a stable role order and capture their versions at apply/approval. Finalization rechecks current policy and verifies the applying/approving actors still have their recorded active roles and capabilities; any relevant policy version change, role change, or missing policy invalidates the prior approval and requires reapply/reapprove or discount removal.
- Allocate discount across positive-gross lines proportionally: compute exact numeric shares, floor each to paise, then distribute residual paise by descending fractional remainder; tie-break `(line_order, sale_line_id)`. Zero-gross lines receive no allocation and do not enter the denominator. The allocation rows must total the exact approved discount; no line net can be negative. A zero subtotal permits no nonzero discount; zero-rate/zero-value requests are treated as no discount and need not create a discount record.
- Missing policy means any nonzero discount is denied. A policy row has no default caps; configuration validates nonnegative amount limits, 0–100 percent limits, and each self ceiling no greater than its corresponding hard cap.

Example: line gross ₹50.01 and ₹50.04; fixed approved discount ₹10.01. Exact proportional shares floor to ₹5.00 each; one leftover paise goes to the second line because its fractional remainder is larger. Final allocations are ₹5.00 and ₹5.01 and sum to ₹10.01. For ties, stable line order then UUID makes retries deterministic.

## 6. Database implementation proposal

These tables are proposals only; none exists locally. Every branch table carries non-null `organization_id` and `branch_id`, composite FK to `branches(organization_id,id)`, and `ON DELETE RESTRICT`. Every tenant relationship uses composite FKs. Use UUID PKs unless a constrained counter/revision is more suitable.

| Proposed table | Key fields and integrity |
| --- | --- |
| `financial_discount_policies` | Org-wide (no `branch_id`); role checked against the existing seven-role enum; `max_amount numeric(19,2)`, `max_percent numeric(7,4)`, `self_amount numeric(19,2)`, `self_percent numeric(7,4)`, monotonically incremented version/update actor/time; PK `(organization_id, role)`. No default row. Policy updates lock and version the row, and an audit row captures allowlisted before/after limits. |
| `sales` | Org/branch, `appointment_id`, `status draft/finalized`, `currency char(3)='INR'`, `subtotal/discount/tax/total numeric(19,2)`, nullable until finalization, event/`business_date`, actor/timestamps, version. Unique appointment guard and composite key for same-appointment child FKs as above. Draft is retained; finalized row immutable. |
| `sale_lines` | Org/branch, `sale_id`, `appointment_id`, required `appointment_service_id`, line order, immutable service/staff/description/price/currency snapshots, quantity 1, `gross/net numeric(19,2)`. Composite same-sale and same-source FKs; unique source claim; index `(org,branch,sale_id,line_order)`. |
| `sale_discounts` | One row per sale; kind fixed/percentage; exact input, approved amount, required reason; `applied_by` and server-derived `applied_by_role`/policy version; nullable `approved_by` and `approved_by_role`/policy version; state; composite sale FK. Mutable only through authorized draft commands; frozen on finalization. Persist both role-specific policy versions to explain the applied/approval decision. |
| `sale_discount_allocations` | Org/branch, discount, sale line, amount `numeric(19,2) >= 0`; composite FKs prove same sale; unique discount/line. Aggregate equality validated in finalize RPC. |
| `invoice_number_counters` | PK `(organization_id,branch_id)`/FK branch; `next_number bigint NOT NULL CHECK (>0)`. Initialize to 1 only on first allocation; increment row-locked in the same transaction. |
| `invoices` | Org/branch, sale, `invoice_number bigint`, issue/event timestamp and business date, currency/totals, versioned internal document snapshot, `replaces_invoice_id`, reason, actor. Unique branch number; partial unique original `(org,branch,sale_id) WHERE replaces_invoice_id IS NULL`; partial unique successor `(org,branch,replaces_invoice_id) WHERE replaces_invoice_id IS NOT NULL`; same-sale self-FK. Immutable; current chain tip is derived as no successor. |
| `payments` | Org/branch/sale, positive `numeric(19,2)`, manual method enum, currency, `recorded_at`, branch `business_date`, actor; sale composite FK; index `(org,branch,sale_id,business_date,recorded_at)`. Insert only. |
| `payment_corrections` | Org/branch/sale, original payment, replacement payment, reason, actor, event time/date. Composite FKs require both payments in the same sale; unique original and unique replacement; old row never deleted. Correction chains are allowed by correcting only the current effective leaf; reject cycles/repeated supersession. Disallow when payment has approved/paid refund. |
| `sale_adjustments` | Org/branch/sale, optional source invoice, type (`credit_note`, `debit_correction`, `cancellation_credit`), signed amount, reason, actor/approver, reversal reference, event time/date. Same-sale composite FKs. Lock sale; enforce adjusted-charge floor and cancellation delta in transaction. |
| `refund_requests` | Org/branch/sale, original payment, negative credit adjustment, positive requested amount, reason, requester/time. Composite FKs force payment and adjustment to same sale. Immutable intent. Request creation checks current available capacities but does not reserve; approval serializes and rechecks. |
| `refund_request_events` | Org/branch/request, transition enum, actor, nullable `approved_amount numeric(19,2)`, reason, correlation ID, event time/date. Append only. Amount is required only on `approved`, positive and no greater than request amount. Under the recommended full-approval rule, it equals the immutable request amount; partial approval requires a versioned API command accepting an amount. Unique/transition checks in RPC; no mutable request status source of truth. |
| `refund_payouts` | Org/branch/request/sale/payment/credit-adjustment, positive amount, manual method, confirmed-by, event time/date, reason. Composite FKs force same sale/payment/adjustment context. Append only; `request_idempotency` unique scope. |
| `financial_idempotency_keys` | Org/branch/actor, command, UUID idempotency key, SHA-256 request fingerprint (`bytea`), result entity/type, correlation ID, committed time. Unique `(org,branch,actor,command,key)`. Do not store raw request text/contact/payment data. `pgcrypto` is installed locally in `extensions`; migration must ensure portable availability before using `digest`. |
| `day_closes` | Org/branch, `business_date`, first-created metadata; unique `(org,branch,business_date)`. Identity only, not a lock. |
| `day_close_reconciliations` | Org/branch/close, monotonically increasing revision, snapshot/ack event time, actor, totals checksum/version; unique `(day_close_id,revision)`. Append only. |
| `day_close_reconciliation_lines` | One row per typed metric and optional payment method: sales/discounts, adjustments, cash/UPI/card/other tenders, due/credit, refund states, cancellations, exception count; amount `numeric(19,2)`, count bigint; unique reconciliation/metric/method. Avoid JSON numeric amounts. |
| `day_close_reconciliation_exceptions` | Append-only exception snapshot keyed to revision with event entity type/id, event timestamp, event date, affected sale date, safe reason code and amount. RPC validates the polymorphic event reference; details contain no PII. A new revision snapshots unresolved post-close events; prior revisions remain unchanged. |

### Constraints, indexes, and deletion

- PK: UUID `id` for all business rows; composite primary keys for organization policy, counter, and date identity where applicable. Unique indexes listed above are hard race guards, including partial invoice indexes.
- FKs: appointment/sale/source lines, sale lines/discounts/allocations, invoice chain, adjustments/payments, payment corrections, refund/request events/payouts, day close/reconciliation/exception all include organization and branch where both sides are branch-owned. Use `ON DELETE RESTRICT` for business/history and do not cascade delete from operational rows.
- Checks: INR on financial docs; positive payment/payout/request; signed adjustment nonzero and at paise scale; no negative sale totals; rate 0–100; sale quantity one; sale total arithmetic; sequence >0; enum values; valid dates; JSON object only where JSON is necessary. Exact numeric input precision is checked before cast in RPC.
- Cross-row aggregates are not `CHECK` constraints: appointment completion/all lines, discount allocation sum, adjusted-charge floor, due/credit, overpayment, refund capacities and state transitions must be checked while holding transaction locks.
- Index each scoped list/filter: `(org,branch,status,created_at desc)`, `(org,branch,sale_id,recorded_at)`, `(org,branch,business_date,event_at)`, request/payment/refund links, audit `(org,branch,event_name,created_at desc)` (the last may require an additive index). Add only after query-plan verification.
- Draft sale/discount fields may be changed only via authorized RPC and only while sale is draft. Final sale, line, discount allocations, invoices, payment, corrections, adjustments, refund events/payouts, committed idempotency results, and close revisions/snapshots are insert-only. Invoice counters update only by allocation. Discount policy is mutable through an audited Owner/Admin command; its policy version invalidates stale draft approval.

## 7. Invoice references and replacement lifecycle

Use a transactional branch row counter, not a PostgreSQL sequence: initialize branch counter at `next_number=1`; lock `invoice_number_counters` row `FOR UPDATE`; allocate the current value and increment. If invoice insertion, audit, or any later step fails, PostgreSQL rolls back both invoice and counter update; no number is consumed. Once a transaction commits, its value is never returned to the counter, including when sale is canceled or document replaced. Store bigint; render as decimal with a minimum six-digit zero-padded display, increasing width as needed; no annual reset.

Finalization and original invoice insertion share one transaction. Unique `(org,branch,invoice_number)` is authoritative. A concurrent finalization serializes on the appointment/sale, then counter. A replacement locks sale and current chain-tip invoice, verifies no child exists, locks/increments counter, inserts immutable successor with new number and same sale. Partial unique successor index is the final guard. Reissue preserves original link and number. A financial-value reissue requires prior linked adjustment and exact current adjusted values; clerical reissue preserves financial totals. No printable tax/GST invoice is approved by this design.

## 8. Authorization, RPC, and transaction contract

### Capabilities

Use existing role names and branch membership model. Add the same financial capability names to TypeScript `src/modules/identity-access/domain/permissions.ts` **and** DB `role_capabilities`; update grant helpers and tests together. `requireCapability` is a server precheck only. Each DB command derives `auth.uid()`, looks up active `user_profiles`/`organization_memberships`, validates capability and invokes existing `private.has_branch_access(organization_id,branch_id)`. Owner/Admin are org-wide by existing helper; Branch Manager/Receptionist require `membership_branches` assignment. No actor, role, organization ownership, branch access, price or total is trusted from browser input.

| Existing role | MVP financial capability envelope |
| --- | --- |
| `organization_owner` | All financial read/write/policy/audit capabilities organization-wide. Refund self-approval still denied. |
| `organization_admin` | Same financial capabilities organization-wide, except existing owner-only identity/ownership controls remain unavailable. |
| `branch_manager` | Assigned branches: sale, invoice, payment reads; checkout; discount approval; payment correction; adjustment/cancellation; request/approve/payout refund; daily close. Cannot configure org policy. Financial audit read remains denied by default, matching current RLS, unless separately approved. |
| `receptionist` | Assigned branches: checkout draft/finalize, sale/invoice/payment reads, manual payment, discount apply/self-approve only under configured self ceiling. No payment correction, adjustment/cancellation/refund, close, policy, audit or cross-branch access. |
| `stylist_therapist`, `inventory_manager`, `customer` | No financial capabilities in MVP. Existing nonfinancial roles remain unchanged. |

Capability names already documented for later implementation: `financial.sale.read`, `financial.sale.draft.create`, `financial.sale.draft.update`, `financial.sale.finalize`, `financial.invoice.read`, `financial.invoice.reissue`, `financial.discount.apply`, `financial.discount.approve`, `financial.policy.manage`, `financial.payment.read`, `financial.payment.record`, `financial.payment.correct`, `financial.adjustment.create`, `financial.refund.request`, `financial.refund.approve`, `financial.refund.withdraw`, `financial.refund.payout.record`, `financial.daily_close.read`, `financial.daily_close.acknowledge`, `financial.audit.read`.

### RPC contract summary

All names below are proposed Postgres command names, not existing functions/routes. All mutations require validated UUID `organization_id`/`branch_id` selectors, `Idempotency-Key` UUID, correlation UUID, and `auth.uid()`. Money input is a canonical decimal string. The database recomputes totals from snapshots. Every call is one PostgreSQL `READ COMMITTED` transaction; audit and idempotency result commit atomically with business rows. A retry of SQLSTATE `40001` or `40P01` may repeat the whole command with the same key/fingerprint; other errors are not retried automatically.

| Proposed command | Capability and transaction contract | Success / principal failures |
| --- | --- | --- |
| `financial_create_or_resume_sale_draft(organization,branch,appointment)` | `financial.sale.draft.create`; lock appointment then ordered service lines; verify tenant/branch and complete state; insert/reuse unique appointment sale and all source claims. Idempotency before mutation; audit `sale.draft.created` only on insert. | Same draft ID on retry/resume. Fail unauthenticated/forbidden, incomplete, zero lines, currency mismatch, existing finalized sale, source already claimed. |
| `financial_finalize_sale(organization,branch,sale)` | `financial.sale.finalize`; lock appointment, lines, sale/discount/policy and invoice counter; revalidate all source links/status/currency; calculate PostgreSQL numeric totals; allocate invoice; stamp one post-lock `event_at`; write invoice, sale totals, audit, idempotency atomically. | Finalized sale and original internal invoice ID/reference. Fail draft/status/source mismatch, policy stale/invalid, duplicate source, invalid total, uniqueness conflict. |
| `financial_set_discount_policy(organization,role,limits,reason)` | `financial.policy.manage`; Owner/Admin only. Derive actor and organization from verified membership; lock policy row; validate configured hard/self caps and self<=hard; increment version and audit safe prior/new limits. No production values are seeded. | New policy version. Fail unauthorized role, invalid limits, stale version, or policy reason validation not approved. |
| `financial_apply_discount(organization,branch,sale,kind,input,reason)` | `financial.discount.apply`; lock sale, policy, draft discount; reject if policy absent; compare amount/percent hard and self ceilings; write allocations; self-approve only within both self limits. A changed draft input clears stale approval. | Draft discount/allocation summary. Fail invalid decimal/rate/negative/excess subtotal, unconfigured policy, hard cap, incomplete reason policy, finalized sale. |
| `financial_approve_discount(organization,branch,sale,reason)` | `financial.discount.approve`; lock sale, policy, discount; require actor != `applied_by`; re-evaluate caps and policy version; persist approver. | Approved discount. Fail self-approval, no pending approval, policy changed/limit exceeded, unassigned branch. |
| `financial_record_payment(organization,branch,sale,method,amount)` | `financial.payment.record`; lock sale and effective payment/correction rows; recompute balance, reject amount > due; capture event time/date and lock sale+event dates; append payment/audit/idempotency. | New payment ID and derived balance. Fail nonfinal sale, invalid method/amount/currency, overpayment, auth/scope, key conflict. |
| `financial_correct_payment(organization,branch,payment,replacement_method,replacement_amount,reason)` | `financial.payment.correct`; lock sale, payment lineage and refund requests; require current effective payment, no approved/paid refund and pending requests withdrawn; insert reversal+replacement+audit. No funds move. | Correction and replacement IDs/balance. Fail already superseded, refund-linked, invalid replacement, cross-sale replacement, scope/key conflict. |
| `financial_create_sale_adjustment(organization,branch,sale,type,amount,reason)` | `financial.adjustment.create`; Owner/Admin/Branch Manager. Lock sale, related adjustments, payments/refunds; enforce nonnegative adjusted charge. For full cancellation, derive exact delta to zero under proposed ADR-0013; never accept browser-calculated cancellation amount. Stamp event time/date; audit. | Adjustment ID and derived due/credit. Fail already canceled, amount/range, authorization, invoice/sale state. |
| `financial_request_refund(organization,branch,payment,credit_adjustment,amount,reason)` | `financial.refund.request`; Owner/Admin/Branch Manager only by current documented role proposal. Lock sale/payment/adjustment and relevant requests; verify same sale and authorized negative credit; validate current capacity and create requested event. Pending request does not reserve, so approval rechecks under locks. | Request ID/state requested. Fail invalid source link, no eligible adjustment/payment, amount above current capacity, authorization. |
| `financial_decide_refund(organization,branch,request,approve|reject,reason[,approved_amount])` | `financial.refund.approve`; lock sale, adjustment, payment, request; require requester != actor; requested state only; enable only after owner confirms all-or-nothing versus partial approval. For all-or-nothing, derive amount from immutable request; for partial, validate explicit amount. Recheck all capacities and reserve approved amount; rejection is terminal. Audit event. | Event ID/state and reserved amount. Fail self-approval, state changed, capacity insufficient, unresolved approval policy, invalid amount, scope. |
| `financial_withdraw_refund(organization,branch,request,reason)` | `financial.refund.withdraw`; requester's own request or Owner/Admin/Branch Manager within scope; lock sale/adjustment/payment/request; append withdrawal; release unpaid reservation. If partially paid, preserve paid rows and close only remainder. | Withdrawn state/paid and released remainder. Fail unauthorized actor, terminal request/no remaining amount, scope. |
| `financial_record_refund_payout(organization,branch,request,method,amount,reason)` | `financial.refund.payout.record`; lock sale, adjustment, payment, request; require approved/not withdrawn; confirm only operator-reported manual payout; recheck request, sale credit, adjustment, payment remaining caps; append payout/audit. | Payout ID and derived credit. Fail not approved, withdrawn/rejected, capacity exceeded, invalid method/amount, auth/scope. |
| `financial_reissue_invoice(organization,branch,invoice,reason)` | `financial.invoice.reissue`; manager/Owner/Admin. Lock sale, current invoice tip and counter; verify no successor; unchanged amounts for clerical-only; financial change only after linked adjustment and with matching snapshot; allocate new reference and audit. | Successor invoice. Fail not tip, existing child, unlinked amount change, sequence/scope. |
| `financial_acknowledge_day_close(organization,branch,business_date)` | `financial.daily_close.acknowledge`; Branch Manager/Owner/Admin. Validate date <= branch-local current date; lock date key; after lock capture ack timestamp; read consistent snapshot; append next revision/typed lines/exceptions and audit. | Revision ID/number/totals. Fail future date, invalid timezone, scope, retry conflict. |

The explicit API correction delta (`replacement_amount`) and reason-validation policy remain review items; do not invent an API contract silently. Reads use RLS-protected queries with role-specific `financial.*.read`; they never expose idempotency data or cross-tenant existence.

### Idempotency, audit, and RLS design

- Use one scoped UUID key per command, unique `(organization_id,branch_id,actor_auth_user_id,command,key)`. Fingerprint a server-canonical JSONB representation with SHA-256. Local catalog confirms `pgcrypto` 1.3 in `extensions`; migration must idempotently ensure the extension/schema before use. Store only hash/result resource/correlation, not raw input. Exact hash returns committed result; mismatch is conflict. A rejected/rolled-back transaction leaves no key.
- Reuse `public.audit_logs`; no audit-events duplicate. Append operation name, entity type/ID, authenticated actor, org/branch, correlation UUID and safe numeric/status before/after summary in the same transaction. Business row holds bounded required reason; audit details do not copy free-form customer/contact/payment text. No credential, card/PAN/CVV or provider payload.
- Existing audit select policy is Owner/Admin only. Add a separate branch-manager policy for allowlisted financial audit event/entity types and `private.has_branch_access`; do not broaden or replace owner/admin policy. Add an INSERT policy only `TO financial_executor`, constrained to `financial.*` event names, `actor_auth_user_id = auth.uid()`, active tenant membership, and branch access; the non-login routine owner alone receives INSERT grant. No authenticated direct INSERT/UPDATE/DELETE and no Receptionist audit reads.
- The MVP financial module has no background financial jobs or payment/webhook endpoints; all commands are authenticated user actions. Any later job must be separately approved, tenant-bound from a server-created job record, idempotent, attributable as a service actor, and must revalidate resource membership/branch in its transaction. Never impersonate `auth.uid()` or let a job/provider payload select arbitrary org/branch. Future provider webhooks require signature/timestamp/replay verification and unique provider-event idempotency before tenant-bound processing; no such integration is part of this scope.
- RLS enabled on every new table at creation; explicit `SELECT` scoped by active membership, branch and named read capability. No `authenticated` direct write grants on financial tables or `audit_logs`. No browser/service-role DML.
- Existing operational mutation style uses public, authenticated, actor-checked security-definer RPCs with `search_path=''`. Financial command wrappers may follow it only if owned by a dedicated `NOLOGIN NOBYPASSRLS` executor role (not table owner), table privileges limited to required DML, RLS remains active/forced as reviewed, `auth.uid()` is checked inside every command, execute is granted only to `authenticated`, and all object references are schema-qualified. Never use `service_role` as the routine owner. A security review and cross-tenant negative tests are required before migration approval.

## 9. Lock order, event dates, and daily close

### Lock order

All command transactions use the same order to avoid cycles:

1. Validate caller claim, organization/branch membership, capability and resource selectors; resolve branch and organization from verified rows.
2. Lock tenant context rows needed for invariants: branch `FOR SHARE` (time zone), organization `FOR KEY SHARE` (currency).
3. Claim/check the scoped idempotency row.
4. Lock business rows in parent-to-child order: appointment; appointment service rows ordered `(line_order,id)`; sale; invoice; invoice counter; adjustments ordered ID; payments ordered ID; refund request ordered ID; close root/revision. A command locks only the applicable suffix and never reverses this order.
5. Capture/recheck event time and acquire transaction advisory locks for **all** affected branch dates in ascending `date` order; then write immutable event(s), audit row and idempotency result.

For an event whose business date is current, compute a candidate with `clock_timestamp()` only after entity locks; acquire date lock(s) in ascending order; capture `event_at` after locks; if the branch-local date advanced while waiting, acquire the newly required later date lock and recapture until stable. The branch date only advances while its zone row is shared-locked, so any newly added date sorts after prior current-date locks; an old sale date is included in the original sorted set. If any implementation ever observes a non-monotone zone/date transition, abort and retry the entire transaction rather than acquire an earlier key out of order. All writes and closes must use this exact algorithm; do not mix it with an alternative lock order.

The date advisory key is a stable 64-bit hash of canonical organization UUID, branch UUID and ISO date, using transaction-scoped `pg_advisory_xact_lock`; a collision can only cause extra serialization, never skip row constraints. All close and financial mutation RPCs acquire it. A write that changes a sale established on date D and is recorded on E locks both D and E. This includes payment, correction, adjustment, refund decision/payout, and reissue where applicable. Invoice finalization locks its event/sale date. No financial transaction changes multiple branches in MVP.

### Why use `clock_timestamp()`

PostgreSQL `now()` and `transaction_timestamp()` equal the time the transaction began. If a transaction begins before midnight and blocks on a sale/date lock until after midnight, those values would misdate the financial event. `clock_timestamp()` reads wall-clock time at invocation. Capture it once **after** all locks and use the same value for the ledger row, invoice issue/finalization field when applicable, audit `created_at`, and derived branch `business_date`. The database transaction remains the atomic unit; timestamp means the accepted database event time after contention, not client time or verified bank settlement time. Failed transactions retain no timestamped rows.

### Close snapshot semantics

- Flow totals are grouped by event business date: sale/invoice finalization date; payment, correction, adjustment, refund request/decision/payout event dates. Appointment service date remains distinct.
- Acknowledgement captures branch date, `acknowledged_at`, typed financial flow totals, sale-cohort due/credit snapshot, cancellation counts/values, unresolved exception event references, actor and revision.
- A later event is a post-close exception for each affected date where `event_at > latest acknowledgement` and either the event date or its related sale date equals the closed date. For example, a payment recorded today against a sale closed yesterday is a current-date tender and a late exception on yesterday's sale cohort; it does not rewrite yesterday's prior revision.
- Any subsequent valid event is retained. The next acknowledgement inserts a new immutable revision and exception snapshot; the old close and its exception list are never updated. Reconciliation does not block new sales, payments, corrections, or refunds.
- Close may select only past/current branch-local date; client cannot supply event times or backdate ledger rows.

## 10. Staged delivery gates and unresolved decisions

| Stage | Scope/dependencies | Entry and exit criteria |
| --- | --- | --- |
| 0. Contract review | Accept ADR-0013 cancellation/event-time clarifications. Record, but do not block base sale/payment stages on, stage-specific open decisions for payment correction, refund approval/payout, and discount reason validation. | No migration until cancellation basis and timestamp/locking contract are accepted. No one-user refund override. Stage-specific tables are introduced only with their feature stage. |
| 1. Financial DB/security foundation | Additive capabilities in TypeScript + DB, transaction/error/idempotency/audit plumbing, narrow executor/security-definer pattern, RLS/grants, cross-tenant constraints, and an append-only guard on existing `audit_logs` consistent with ADR-0005. | Migration catalog/RLS/grants verified; two-org/two-branch DB security tests pass; audit rollback/idempotency and role guards pass; privileged runtime role cannot mutate/truncate audit. Feature tables are not pre-created ahead of their accepted stage. |
| 2. Sale drafts/finalization/invoice references | Reuse completed appointments and snapshots; source FKs/uniqueness; original invoice. Discounts remain zero-only/unavailable. | Completion/source race tests, double-finalization, counter concurrency/rollback/no reuse, audit, tenant/role tests pass. |
| 3. Manual payments and payment corrections | Split/partial manual payments, exact derived balance, overpayment prevention; correction waits for approved `replacement_amount` semantics. | Independent-session competing last-payment test; exact idempotency; corrected/replacement history; no unsupported settlement claims. |
| 4. Adjustments/refunds | Linked credit/debit/cancellation adjustment, refund event workflow/reservation/payout. | Requires accepted cancellation amendment and owner decisions on approval amount and payout-actor overlap; positive-charge cancellation can be enabled separately from the unresolved zero-charge edge. Full cancel tests against partial/full paid and prior adjustment; independent-session approval race and capacity tests; payout evidence tests pass. Self-approval remains denied. |
| 5. Discounts and policy | Role/org policy config, exact calculations, allocation and independent approval. Base sale remains usable without discounts. | No production caps seeded; discounts remain denied until Owner/Admin validly configures policy and product accepts reason rules. Rounding, cap changes, reapproval and allocation tests pass. |
| 6. Daily close/reconciliation | Date locks, typed totals, immutable revisions and exception snapshots. | Time-zone boundary, lock wait across midnight, same-day race, old-sale/late-payment exception and re-ack tests pass. |
| 7. Frontend/reporting | Checkout, invoices, payment/refund workflows, close, financial reads in existing Next.js modules. | Depends on corresponding backend stages passing; browser role paths verified. No financial mock metrics in production. |

### Decisions that block only their feature vs all implementation

- **Blocks any financial migration:** accept proposed cancellation calculation and timestamp/locking clarification (ADR-0013) because wrong behavior can destroy a customer credit or create date misstatement.
- **Blocks payment correction only:** confirm replacement amount semantics; ordinary manual payments can proceed without corrections if correction command remains unavailable.
- **Discount feature only:** numeric caps need not be universal, but nonzero discounts must stay disabled per organization/role until configured. Discount reason-content validation must be approved before UI enables it.
- **Refund self-approval:** no requester may approve their own refund, and no sole-user exception may be introduced under this task's instruction. ADR-0012 remains unchanged; this task-specific rule is mandatory.
- **Refund decision/payout only:** owner approval is needed on whether approval is all-or-nothing and whether payout actor may overlap requester/approver. Until decided, request intents may be recorded after current-capacity validation, but decision and payout commands remain unavailable. Recommended approval is all-or-nothing for the request amount; partial payouts remain allowed.
- **Zero-charge cancellation:** unresolved distinction between a free/fully-adjusted-to-zero sale and a prior cancellation. Do not emit a zero-value marker or re-cancellation until owner decides the lifecycle; positive-charge cancellation can follow the accepted full adjusted-charge rule.
- **Printable legal invoice/tax claims only:** professional accountant/legal review; internal branch reference and non-tax commercial record may proceed with explicit labeling.
- **Unblocked after stage 0:** base no-discount sale/invoice, manual tender, derived balances, and daily-close foundations can be implemented without gateway, tax, inventory, or AI.

## 11. Verification matrix

All concurrency tests require at least two independent PostgreSQL sessions/connections, barriers to force overlap, and database assertions after both transactions commit/rollback. Sequential unit tests do not prove race safety. Use isolated organization A with multiple branches and organization B; include Owner/Admin, Branch Manager, Receptionist, Stylist and unauthorized actor memberships. Never test isolation only within one tenant.

| Layer | Required cases and expected evidence |
| --- | --- |
| DB schema | Composite appointment/sale/source FKs; attempt cross-org, cross-branch and mismatched appointment/source line; unique sale per appointment; unique source service claim; invoice branch uniqueness/original/successor partial indexes; RLS enabled; authenticated direct DML denied; finalized-row update/delete rejected. |
| Appointment state | Sale draft/finalize rejected if parent not completed, any service line not completed/canceled/no-show, no service rows, wrong org/branch/currency; accepted only when every service and parent complete. Race completion against finalization in independent sessions; exactly one valid serial outcome. Walk-in and reception appointment share identical path. |
| Sale race | Two callers create/resume same appointment with same/different idempotency keys; one sale and one line per source; same retry returns same result; different key resumes same draft; two simultaneous finalizations produce one invoice only; cancellation never releases source line. |
| Invoice | Concurrent same-branch different-sales finalizations allocate unique monotonically increasing references; branches have independent counters; forced later failure rolls back counter and invoice; committed cancelled/reissued reference never reused; two successor attempts create only one child; chain same sale/branch. |
| Money unit/property | No binary float; decimal strings and exponent/malformed/negative/excess scale rejection; 4-place percent boundary; line positive half-paise rounds away from zero; zero service line; subtotal/discount allocation; largest-remainder ties and uneven values sum exactly; no negative line net. |
| Balance unit/DB | Assert all numerical examples in §4; partial and multiple adjustment/payment sequence; cancellation after partial/full payment credits full adjusted charge, not due; corrected payment excludes old/adds replacement exactly; payout increases raw balance by exact payout amount. |
| Payments/API | Manual methods only; split/partial; overpayment rejected sequentially and concurrently; exact idempotent retry yields one payment; different fingerprint conflicts; rejected transaction leaves no key/audit; payment correction requires reason/new amount, no gateway claim, disallowed after approved/paid refund. |
| Discount authorization/DB | No policy/nonzero discount denied; per-org/role values differ; amount and effective-percent caps both enforced; self threshold boundary; independent approver required over either ceiling; self-approval denied; policy update races/invalidates stale approval; role/cross-branch denial; fixture values never seed production. |
| Refund race | Pending does not reserve; two simultaneous approvals compete for same sale credit/adjustment/payment and only capacity-valid totals approve; concurrent payouts cannot exceed any cap; a fully reserved request can consume its own reservation while excluding other requests' reservations; pending rejected/withdrawn releases; partial payout + withdrawal preserves paid evidence; requester cannot approve self for every role; test payout-actor overlap according to the owner-approved rule before enabling payout. |
| Tenant/RLS | Two orgs × multiple branches and roles; forged org/branch IDs, context cookies, direct route/RPC, cross-scope parent IDs return safe denial/no existence leakage; every finance table read is capability + RLS scoped; no anon/auth DML. Owner/Admin org scope; manager/receptionist assigned scope; others no financial data. |
| Audit/idempotency | Every mutation has actor/org/branch/entity/operation/correlation and required reason persisted; only allowlisted safe before/after; no PII/credentials/card/payment secrets. Audit and idempotency rows roll back with business action. Retry/fingerprint mismatch and simultaneous same-key calls verified. Authenticated direct DML and privileged-runtime UPDATE/DELETE/TRUNCATE attempts against audit fail. Owner/Admin audit scope is organization-wide; Branch Manager/Receptionist audit read is denied unless separately approved and tested as branch/financial-event-only. |
| Time/close | Use actual `Asia/Kolkata` and another branch IANA zone; test midnight, DST zone, invalid stored zone fail-closed; start transaction before midnight, block until after, verify event date from post-lock `clock_timestamp`; concurrent event vs close serializes; past/current accepted, future denied; event after acknowledged close retained and recorded as exception; old sale/current event touches both close dates; new acknowledgement appends revision, prior revision unchanged. |
| API/unit/browser | Zod schema and stable safe error tests; monetary pure-function tests run against decimal strings/PG numeric oracle; API bypass attempts denied; Playwright receptionist checkout/split tender, manager approval/refund, invoice reissue, and close exception path. Do not accept route-render-only evidence. |

## 12. Open review items

1. Accept/reject proposed ADR-0013 full-cancellation basis and post-lock wall-clock timestamp/date-lock rule before financial migration.
2. Confirm payment correction includes an explicit replacement amount and whether a correction to zero (payment void without replacement) is intentionally unsupported in MVP. Until then keep payment-correction command disabled.
3. Approve discount percentage precision, reason-content rule, and whether independent approver hard caps also apply; no production defaults. Nonzero discount is denied until configured and policy version current.
4. Approve refund all-or-nothing vs partial approval and whether the payout actor may equal requester or approver. Until then keep decision and payout commands disabled.
5. Decide whether a zero-adjusted-charge sale needs a cancellation marker and whether re-cancellation after a reversal is allowed.
6. Obtain professional invoice/tax/credit-note requirements before any printable or compliance claim; no requirement to block internal records.
7. Verify branch timezone has not been changed by unsupported direct SQL. Existing setup RPC validates it; schema itself does not.

## 13. Verification performed for this blueprint

- Read the project rules, accepted ADRs, product, role/backlog, schema/API/security/system documents, progress and existing financial plan.
- Inspected current migrations and Next.js auth/tenant/permission plus appointment, walk-in, customer, service, staff, audit and dashboard paths.
- Read-only local database catalog queries verified columns/types, constraints, indexes, RLS/policies, grants, routine security metadata, `pgcrypto` installation, time-zone validation path, and absence of financial tables/RPCs. Local database only.
- No application tests, migration commands, database writes/resets, production access, or code changes were performed. Verification matrix above is planned acceptance evidence, not tests already run.
