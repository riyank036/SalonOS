# Implementation Backlog and Release Dependencies

Status: proposed sequencing. This is not authorization to start implementation.

## Definition of ready for every item

- Product acceptance criteria and role/capability decision are approved.
- Tenant/branch ownership and RLS behavior are specified.
- Input validation, transaction boundary, audit events and test level are identified.
- Any external provider, legal/tax treatment or data-retention dependency is approved.
- For financial items, amount precision/rounding, idempotency, concurrency constraints, correction semantics and role approval boundaries are specified; required organization policy values are configured before use. Follow the staged [financial technical blueprint](../implementation-plans/financial-implementation-blueprint.md). No financial migration begins until proposed ADR-0013 cancellation/event-time clarifications are accepted.

## Foundation release

| Order | Epic | Outcome | Dependencies | Required verification |
| --- | --- | --- | --- | --- |
| FND-01 | Application foundation | Next.js TypeScript skeleton, configuration, lint/test harness, documented environment boundary | ADR-0001 | Build/lint/test baseline; secret scan. |
| FND-02 | Identity and membership | Supabase Auth integration, profiles, memberships, role-capability authorization | FND-01, ADR-0002 | Unit + integration tests for membership and role denial. |
| FND-03 | Tenant context/RLS | Organization/branch context resolver and RLS migrations/policies | FND-02 | Database tests for cross-org and unassigned-branch denial. |
| FND-04 | Audit/observability primitives | Request correlation, structured logging/redaction, audit writer | FND-01–03 | Audit atomicity and log-redaction tests. |

## Pilot MVP release

| Order | Epic | Outcome | Dependencies | Required verification |
| --- | --- | --- | --- | --- |
| MVP-01 | Setup catalog | Organization, branch, staff, service/category and eligibility configuration | FND-03 | RBAC/RLS and validation tests. |
| MVP-02 | Customer CRM core | Customer record, contact preference and service-note timeline | MVP-01 | PII scope and branch/role read tests. |
| MVP-03 | Scheduling | Appointment/walk-in lifecycle, branch calendar, staff conflict checks | MVP-01–02 | State-transition, time-zone, conflict and E2E receptionist test. |
| MVP-04 | Service delivery | Authorized staff progress assigned service lines through start and completion | MVP-03 | State-transition, staff-assignment, role-scope and E2E service lifecycle tests. |
| MVP-05 | Checkout, invoices and dues | One resumable sale per completed appointment; all service lines use same-appointment composite FKs and unique settlement claims; one original internal invoice with transactional branch counter; split/partial manual payments and derived due/credit. Discounts are a later gated stage and unavailable when policy is missing. | MVP-04, ADR-0005, ADR-0012, ADR-0013 accepted | Same-tenant/branch/appointment FKs + uniqueness; completion/source races; decimal/rounding; invoice rollback/concurrency/no-reuse; overpayment/idempotency; audit atomicity and RLS. |
| MVP-06 | Corrections and refunds | Append-only linked adjustments, full cancellation reducing adjusted charge to zero, reversal+replacement payment correction, independent refund approval/reservations and separate manual payout; controlled linked invoice reissue | MVP-05, ADR-0005, ADR-0012, ADR-0013 accepted; replacement amount contract; refund decision/payout policy approval | Immutable history, cancellation after partial/full payment and prior adjustments, no source-line release, refund capacity races, requester/approver separation, idempotency, authorization and rollback. Payment correction and refund decisions/payout stay disabled until their remaining semantics are approved. |
| MVP-07 | Audit and daily close | Branch-local reconciliation of sales, discounts/adjustments, tenders, due/credit, refund states, cancellations and post-close exceptions | MVP-05 and relevant MVP-06 features, ADR-0012, ADR-0013 accepted | Post-lock timestamp/date math, midnight wait, totals reconcile to source events, append-only revisions, post-close exception visibility and scope tests. |
| MVP-08 | Follow-up queue | Manual rebooking/follow-up tasks | MVP-02–03 | Permission and customer-scope tests. |
| MVP-09 | Commission-ready attribution | Finalized service lines retain attributed staff and commission-basis inputs; no payout calculation | MVP-05 | Snapshot immutability, staff attribution and correction/reversal tests. |

## Post-pilot candidates

1. Commission rule engine and immutable calculated commission entries.
2. Inventory product/supplier/receipt/count/adjustment ledger, then controlled consumption.
3. Approved notification provider with consent, templates, delivery callbacks and idempotency.
4. Membership/package/loyalty ledger after accounting/refund rules are approved.
5. Multi-branch operating UX after pilot data proves branch model needs.
6. AI drafting experiment with human approval and evaluation corpus.

## Explicit blockers

- Financial migrations: accept proposed ADR-0013 cancellation basis and event timestamp/date-lock clarification first. Payment correction remains gated on replacement amount/void semantics; ordinary payments do not depend on correction.
- Discounts: no global caps; use explicit organization/role policy and fail closed. Discounts remain unavailable until reason validation is accepted. This does not block no-discount checkout.
- Refund requester/approver self-approval is denied for every MVP organization; no sole-user override. Approval amount and payout-actor overlap remain unresolved and block refund decisions/payout only.
- Tax/GST claims and printable tax invoice format: accountant/legal review.
- Payment gateway capture/refunds: provider contract, webhook verification, reconciliation and authorization design.
- WhatsApp sending: provider choice, consent/opt-out, templates, DLT/WhatsApp policy review where applicable.
- Payroll/attendance: employment/payroll rules and commission policy validation.
- AI autonomy: privacy review, model/provider selection, grounded data interfaces, escalation and evaluation plan.
