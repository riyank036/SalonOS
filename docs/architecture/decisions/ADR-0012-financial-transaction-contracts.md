# ADR-0012: Appointment-bound financial transactions and immutable correction records

- Status: Accepted for the MVP contract; numeric policy values and legal/tax details listed under Open decisions remain unresolved.
- Date: 2026-12-05
- Builds on: [ADR-0005](ADR-0005-financial-records-and-audit.md), without changing or superseding its immutability and audit requirements.

## Context

The operational database already records services, staff, customers, appointments, service delivery, branch context, and audit events. It has no financial tables or RPCs. The MVP needs service checkout, invoice/receipt records, manual tenders, corrections/refunds, and branch-day reconciliation without duplicating those operational records or weakening tenant controls.

## Decisions

### Sale scope and source integrity

- A sale is required to reference exactly one existing appointment; one appointment has at most one sale record. Product and non-appointment sales are deferred. A walk-in is an appointment and uses the same path.
- Sale drafting/finalization is allowed only after the appointment and all of its service lines are completed. The draft includes all those lines, with one sale line per source `appointment_services.id`.
- `sale_lines.appointment_service_id` is required in this MVP and has composite same-organization/same-branch foreign keys. A unique constraint prevents one operational service line from appearing in two sale lines, including under concurrent draft/finalize requests.
- A draft is resumable and retained. Finalized sales, invoice documents, and their source-line claims are never deleted or silently released. A cancellation is a full credit adjustment; it does not make the completed service eligible for another sale. Corrections and replacement documents remain linked to the original sale and invoice chain.
- Sale customer identity is obtained through the referenced appointment. The sale does not copy a second authoritative customer relationship.

### Currency and calculation

- MVP currency is INR for all branches in an organization; currency conversion and tax calculation are out of scope. Validate the organization's currency and each appointment-service currency at sale creation/finalization.
- Retain the operational service price snapshot precision (`numeric(19,4)`). At finalization, round each service line gross to paise with PostgreSQL `round(numeric, 2)` (positive half-paise rounds away from zero); persist financial totals as exact `numeric` at two-decimal precision. Authoritative arithmetic uses PostgreSQL `numeric` and/or a verified decimal implementation, never JavaScript binary floating point.
- MVP tax amount is zero. The document is an internal commercial invoice/receipt record only; no GST rate, GST compliance claim, filing, or legally approved printable tax form is implied.
- One sale-level discount is supported in MVP: fixed INR or percentage from 0 to 100. Its rounded total is allocated pro rata over positive line gross amounts. Floor each allocation to paise, then assign leftover paise by descending fractional remainder with `(line_order, sale_line_id)` as stable tie-break. The allocations must sum exactly to the approved discount and no line net may be negative.
- Persist discount input, applied amount, reason, applying actor and approving actor, plus one allocation row per affected sale line. Discount and allocation records become immutable when the sale finalizes.

### Discount policy and approvals

- A single organization-level policy defines hard discount caps and self-approval ceilings per role, in both percentage and INR amount. Organization Owner/Admin may configure it; Branch Managers may approve within it but cannot edit organization policy. Every policy change is audited with actor, reason, and correlation ID.
- A request must satisfy both the configured amount and percentage hard caps. A role may apply and approve its own discount only if both self-approval ceilings are satisfied; the same actor is stored as `applied_by` and `approved_by`. Above either self-approval ceiling but within both hard caps, a second authorized approver is required. Above either hard cap, reject.
- Missing policy values fail closed: no discount is allowed until an owner/admin configures the policy. Numeric cap/ceiling values are not set globally by this ADR and remain an organization setup decision before pilot use.

### Payment, due, corrections, and refunds

- Payments are separate append-only records for manual cash, UPI-recorded, card-recorded, and other tender. Split and partial payments are allowed. Gateway capture, card data, and provider settlement claims are excluded.
- Each payment operation locks the sale and calculates `raw_balance = finalized_sale_total + sum(signed_sale_adjustments) - sum(effective_payments) + sum(completed_refund_payouts)`. Effective payments exclude payments reversed by a payment correction. `due = max(raw_balance, 0)` and `customer_credit = max(-raw_balance, 0)`. The adjusted charge may never fall below zero. Approval of a refund reserves capacity but does not change either balance; only a committed payout reduces customer credit. A payment above current due is rejected. No stored mutable outstanding balance is authoritative.
- Mistaken payment-mode/entry correction is a full reversal plus replacement payment in one transaction with a reason. It is not a refund. A payment cannot be corrected after an approved/paid refund references it; pending requests must first be withdrawn. Actual money returned to the customer is a refund payout.
- A refund request references exactly one original payment and an authorized credit/cancellation adjustment on the same sale. Request, approval/rejection, and payout are distinct records/events. Partial and multiple payouts are allowed. A request is limited to the minimum of its remaining approved request amount, the selected adjustment's unreserved credit, sale-level customer credit not already reserved by approved unpaid requests, and the original payment's remaining effective amount not already reserved or paid out. Lock the sale, adjustment, payment, and outstanding request state before checking these aggregate caps. Rejection/withdrawal releases its reservation. A payout is recorded only after an operator confirms manual money movement; no external payout is initiated. It reduces existing customer credit and does not create another credit adjustment.
- A refund requester cannot approve their own request. Branch Managers can request/approve within assigned branches (for different actors); Owners/Admins can act across the organization. An authorized approver or payout actor records the manual payout. Whether a sole active finance user can use an audited self-approval override is unresolved; until decided, self-approval is denied.
- Post-finalization corrections are append-only signed credit/debit adjustments linked to the sale and source invoice. Full cancellation is a full credit against the remaining obligation. Correcting a credit/debit is a linked reversing adjustment. The original sale, invoice, payment and service-line links remain intact.

### Invoice references and replacement documents

- Finalizing a sale creates its original invoice atomically. Each branch has an internal integer counter beginning at 1, rendered as a branch-local decimal sequence with a minimum six digits and no annual reset. The `(organization_id, branch_id, invoice_number)` uniqueness constraint is authoritative.
- Allocation locks and increments the branch counter in the same database transaction as invoice insertion. A failed/rolled-back transaction consumes no number. Once an invoice commits, its number is never reused, including after cancellation or replacement.
- One original invoice exists per sale. A replacement invoice is a new immutable row in the same sale chain with a new number and `replaces_invoice_id` pointing to its immediate predecessor. Only one successor per predecessor is permitted; the chain tip is the current document. Reissue requires a reason and authorization. If the corrected document changes financial values, it also requires a linked adjustment/credit-note record; a clerical-only reissue keeps exact financial values and is linked by its invoice chain and audit event. It does not create another sale or release service lines.
- Internal numbering is not GST invoice numbering. The exact printable fields and any legally required series/format require accountant/legal review before a printable tax invoice is offered.

### Transactions, retries, tenant controls, and audit

- Finalize-sale/invoice, discount approval, payment, payment correction, refund approval/payout, sale adjustment/reissue, and day-close snapshot/acknowledgement are individual atomic database transactions. Audit rows, idempotency results, invoice counters, source claims, and business rows commit or roll back together.
- Every financial write requires an idempotency key scoped by organization, branch, authenticated actor, and command. Store a canonical request fingerprint and committed result. Exact retry returns that result; reuse with a different request returns conflict. Failed transactions do not consume a key.
- Use row locks for appointment/source lines, sale balance, original payments, invoice counter, and close/reconciliation. Acquire locks in a consistent order. A database unique constraint is the final guard against duplicate appointment sales/source-line settlement; transaction-level tests must prove it.
- Reuse existing append-only `public.audit_logs`; do not create a duplicate generic audit system. Use allowlisted event details with actor, org/branch, operation, entity, reason, correlation ID, and safe before/after values. Do not store customer contact, credentials, PAN/CVV, raw provider payloads, or payment secrets.
- Financial reads and writes use server capabilities plus RLS and composite tenant/branch FKs. Browser roles have no direct write grants on finalized financial tables. Transaction RPCs must derive actor from `auth.uid()` and independently verify tenant, branch, capability, resource state, and amount. A narrowly hardened private `SECURITY DEFINER` routine is acceptable only if required for atomic writes while direct DML is revoked; use a least-privilege non-bypass owner, pinned `search_path`, restricted execute, and negative authorization/RLS tests. Existing operational policies are unchanged.

### Daily close

- A close is a branch-local calendar business-date reconciliation and acknowledgement, not a lock. Sales are attributed to the branch-local date of invoice finalization; payments and payout events to their branch-local record date; appointment service date remains available through the appointment.
- For each financial event, the database transaction timestamp is authoritative; after acquiring the relevant locks, derive `business_date` with the branch's persisted IANA time zone. Reject client-supplied event dates and backdating. A close may target a past or current branch-local date, never a future date.
- The close snapshot includes finalized sales, discounts/adjustments, payments by method, derived due/credit balances, refunds by requested/approved/paid state, cancellations, and unresolved exceptions. Store immutable reconciliation revisions; a later acknowledgement adds a revision and does not overwrite the earlier one.
- Financial writes and close snapshots serialize on transaction advisory locks derived from organization, branch, and every affected business date (including the original sale date and the date the correction/payment/refund was recorded), acquired in sorted order. If a write commits after a close for an affected date, retain it and expose it as a post-close exception until a later reconciliation acknowledges the new snapshot. No later correction/refund/payment is rejected solely because a close exists.

## Consequences

- The financial schema needs an explicit appointment-service source FK, unique appointment/source constraints, a branch invoice counter, a policy row per organization/role, discount allocation rows, payment correction/reversal history, separate refund request events and payout rows, financial idempotency records, and close revision snapshots. These are financial records, not duplicates of operational entities.
- Outstanding balances are derived from the immutable event history. If performance later requires materialization, it must remain a rebuildable cache and be introduced by a new ADR.
- Financial access for an assigned Branch Manager may require a narrowly additive branch-scoped RLS policy for financial audit events. Existing `audit_logs` policies must remain intact.
- Every database gate must include multi-tenant/branch tests, race tests, transaction rollback, idempotency, exact decimal, role, and audit assertions before the next financial stage.

## Open decisions (implementation blockers)

1. Organization owners must set numeric discount hard caps and per-role self-approval ceilings before applying discounts. No global threshold is assumed.
2. Define behavior for a one-person organization that has no independent user to approve a refund; default self-approval remains denied.
3. Accountant/legal review must approve the printable invoice/credit-note content, tax fields, numbering requirements, and retention rules before those are claimed or offered.
4. Confirm discount reason length/content policy and any category/service exclusions before building the discount UI; amounts, actors and accounting mechanics are defined here.

## Links

- [Financial implementation plan](../../implementation-plans/financial-foundation.md)
- [Database schema](../database-schema.md)
- [API specification](../api-specification.md)
- [Security architecture](../security-architecture.md)
- [PRD](../../product/PRD.md)
- [User roles](../../product/user-roles.md)
