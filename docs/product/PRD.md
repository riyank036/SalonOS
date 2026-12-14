# SalonOS AI Product Requirements Document

Status: proposed for approval. Date: 2026-12-02. This specification is product planning, not an implementation authorization.

## Vision

SalonOS AI helps Indian salon operators run a trustworthy day from appointment to close: one authoritative record for bookings, service delivery, money, customer follow-up and accountable corrections. AI will assist people only after the underlying operational data and controls are dependable.

## Target users

- **Primary:** owners and branch teams at small-to-mid-sized salons, initially a single-branch pilot business that can later expand to multiple branches.
- **Secondary:** stylists/therapists who need a short, service-contextual work surface; inventory managers at businesses that have operational discipline for stock.
- **External:** customers booking, receiving reminders and viewing permitted information.

## Scope resolution

1. The platform data model, access model and service catalog are multi-organization and multi-branch from the first implementation.
2. The first pilot experience is deliberately **single-branch**: no cross-branch customer balance redemption, stock transfer or consolidated multi-branch operating workflow is promised.
3. “Invoice” in the MVP means a durable commercial receipt/invoice record. GST configuration, tax calculations, filing and compliance claims are excluded pending Indian tax/legal validation.
4. AI, payment-gateway capture, WhatsApp delivery, payroll, packages, loyalty and inventory automation are not MVP commitments.

## Product goals

1. Let front desk staff book a customer or walk-in, assign service/staff, check in, complete service and collect a clear payment record without duplicate entry.
2. Let an owner trust the day-close view because corrections, cancellations, discounts and payment changes are attributable and explainable.
3. Preserve a minimal customer history that enables better rebooking and follow-up without turning the MVP into a marketing suite.
4. Protect one organization and branch’s data from another at server and database layers.

## Non-goals

- Copying competitor UI, code, assets or proprietary workflows.
- Payroll, government tax filing, accounting-ledger integration, card/UPI gateway processing, WhatsApp sending, autonomous AI, customer mobile apps or market-place discovery.
- Claims of legal, tax, payment or messaging compliance before specialist review and verification.

## MVP functional requirements

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| MVP-01 | Organization/branch operational setup | P0 | Authorized organization users can create/manage their permitted branch(es), business hours, services, staff and service eligibility; every mutation is organization scoped. |
| MVP-02 | Customer record | P0 | Staff may find or create a minimal customer profile by permitted identifiers; profile shows only permitted branch/organization history and structured service notes. Duplicate detection is advisory, never an automatic merge. |
| MVP-03 | Appointment and walk-in | P0 | Reception can create, reschedule, cancel (with reason) and check in an appointment/walk-in for a permitted branch; staff assignment and service duration are explicit; invalid status transitions and overlapping exclusive staff appointments are rejected. |
| MVP-04 | Service delivery | P0 | Authorized staff can view their assigned appointments and mark allowed service lifecycle transitions; receptionist/manager controls exceptions. |
| MVP-05 | Checkout and dues | P0 | An authorized user can create one resumable sale per completed appointment, containing all completed service lines exactly once; service lines retain their appointment-service and staff/price snapshots. One original invoice is allocated atomically at finalization. Fixed or percentage sale discounts require a configured policy and line allocations that sum exactly to the approved discount. One or more manual payment allocations are supported; overpayment is rejected and due is derived. |
| MVP-06 | Corrections and refunds | P0 | Finalized sales, invoices and payments are immutable. Corrections/cancellation use linked append-only signed adjustments; a cancellation never releases its appointment service lines. Refund requests reference an original payment and same-sale authorized credit adjustment, require independent approval and reason, and distinguish approval from operator-confirmed manual payout. No real payout is initiated. A replacement invoice is a new linked document with a new reference. |
| MVP-07 | Audit and daily close | P0 | Owner/manager can see a branch-local business-date snapshot of finalized sales, discounts/adjustments, payments by method, derived dues/credits, refund requests/payouts, cancellations and unresolved/post-close exceptions. Reconciliation revisions are append-only; a close never blocks later valid events. Material actions have audit evidence in the same transaction. |
| MVP-08 | Rebooking/follow-up queue | P1 | Authorized users can record a manual follow-up task and proposed next-visit date; no automated message is sent. |
| MVP-09 | Commission-ready attribution | P1 | Finalized service lines retain attributed staff and commission basis inputs; no payroll or commission payout is calculated in MVP. |

## Future scope

| Horizon | Modules | Entry condition |
| --- | --- | --- |
| Next | Multi-branch operations, inventory receiving/counting/adjustment, controlled consumption, simple commission rules, approved notification provider | MVP event quality, RLS tests and pilot workflows are stable. |
| Later | Memberships, packages, loyalty, gift balances, refunds through provider, supplier orders, advanced reports, public online booking | Ledger rules, legal/accounting policies and operational ownership are approved. |
| Discovery | WhatsApp assistant, AI drafting/briefing, multilingual customer conversations, AI owner insights | Consent, provider, evaluation, human escalation, data minimization and audit design are approved. |

## Core business rules

1. Every tenant-owned record has `organization_id`; every branch-operational record also has a non-null `branch_id` belonging to that organization.
2. An organization-wide record has `branch_id = NULL` only where explicitly allowed; it is never interpreted as “all organizations.”
3. Appointment status transitions are validated server-side. A cancelled appointment cannot be checked in or completed; a completed service cannot be reassigned without an auditable correction.
4. One sale belongs to exactly one completed appointment; each completed service line can be claimed by only one sale line. A unique database constraint prevents duplicate settlement during concurrent requests. Walk-ins use the same appointment relationship. Products and non-appointment sales are deferred.
5. One original invoice is created for a finalized sale. A replacement is a linked new document with its own permanent branch-specific internal reference. A committed or cancelled reference is never reused; a rolled-back allocation consumes no number.
6. INR is the initial organization currency and is shared by its branches. Service price snapshots retain `numeric(19,4)` precision; final line and financial values round to paise using PostgreSQL numeric rounding. Authoritative arithmetic never uses JavaScript floating point. Currency conversion and GST calculation/claims are excluded.
7. `adjusted_charge = finalized_sale_total + signed_adjustments`; `raw_balance = adjusted_charge - effective_manual_payments + completed_refund_payouts`; due and sale-level customer credit are derived as `max(raw_balance,0)` and `max(-raw_balance,0)`. Overpayment is rejected. Sale credit is not a wallet and cannot be transferred to another sale. Refund reservations do not change posted balance; payout consumes credit and is bounded by linked adjustment and source payment.
8. Discount fixed/percentage input is organization-policy checked, server-calculated, reasoned, attributed to applying and approving actors, and allocated across immutable sale lines with a deterministic largest-remainder rule whose sum equals the approved discount. No discount is allowed until policy caps are configured.
9. Finalization, payment/correction/refund, invoice numbering, and related audit/idempotency writes occur in one transaction. A retry with the same key and request returns the original result; same key with a different request is rejected.
10. Discount, payment correction, sale adjustment/cancellation, refund request/approval/payout and invoice reissue require a reason and a role with the relevant capability. A refund requester cannot approve their own request.
11. Daily close is a branch-local calendar-date reconciliation acknowledgement, not a lock. Later same-date activity is retained as a post-close exception and appears in a new reconciliation revision.
12. Customer contact preferences and consent are captured before any future outbound integration; no customer message is sent by MVP.
13. No MVP tax rates are configured or calculated; tax is zero/absent in the internal financial record. No document may be labeled a GST tax invoice or GST-compliant before professional review.
14. Financial event dates are assigned by the database using the branch's persisted IANA time zone; clients cannot backdate financial events. Daily close is allowed for past or current branch-local dates, not future dates.
15. A full sale cancellation reduces adjusted charge to zero after prior adjustments; it does not write off only the currently unpaid due. This explicit requirement is documented in the financial blueprint; its database calculation/time-lock detail is proposed in ADR-0013 and must be accepted before a financial migration.

## Non-functional requirements

- **Security:** server RBAC and PostgreSQL RLS are mandatory; browser authorization is never sufficient.
- **Correctness:** idempotency for future external callbacks; transactionally consistent money/status operations; append-only audit record.
- **Availability:** define measurable service objectives before production; graceful error states must not duplicate financial actions.
- **Privacy:** minimize PII, role-scope customer notes, redact secrets/PII from logs and retain data per an approved policy.
- **Performance:** target responsive branch-day calendar and checkout interactions under expected pilot load; concrete budgets are a pre-implementation performance decision.
- **Accessibility:** keyboard-operable front-desk operations, labelled controls and accessible error messages are required for production UX.
- **Observability:** correlation IDs, structured server logs, error tracking and audit trails must distinguish system error from rejected authorization/validation.

## Dependencies

```text
Organization + role membership
  -> branch context + server authorization + RLS
  -> services + staff availability + customers
  -> appointments/walk-ins + service delivery
  -> sale/invoice + payments + audit events
  -> daily close + follow-up queue
  -> (later) commissions, inventory, memberships, integrations, AI
```

## Success measures for pilot (validate before setting targets)

- Percentage of completed visits represented by an appointment/walk-in and finalized sale.
- Time from client arrival to check-in, and from checkout start to finalized receipt.
- Count and reason distribution of invoice/payment corrections.
- Daily close discrepancy count and time to resolve.
- Staff/owner confidence from structured pilot interviews.

See [user roles](user-roles.md), [user flows](user-flows.md), [implementation backlog](implementation-backlog.md), the [system architecture](../architecture/system-architecture.md), and [ADR-0012](../architecture/decisions/ADR-0012-financial-transaction-contracts.md) for the accepted financial contracts and remaining policy/legal blockers.
