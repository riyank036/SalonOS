# Product opportunities and recommended MVP

Research date: 2026-12-02. Recommendations are hypotheses pending interviews and workflow observation.

## Decision principle

Win the “front desk to trusted daily close” loop for a small number of target salons before becoming a broad all-in-one suite. DINGG’s publicly claimed breadth validates that the market expects an integrated operating system; it does not require SalonOS AI to launch with equal breadth.

## Prioritized opportunities

| Priority | Opportunity | Customer value | Effort | Risk | Dependencies | Evidence status |
| --- | --- | --- | --- | --- | --- | --- |
| P0 | Fast appointment + walk-in calendar with staff/branch capacity | Very high | Medium | Medium | Services, staff availability, customer record, tenant isolation | Hypothesis, supported by documented competitor booking workflows |
| P0 | Checkout with service/staff attribution, payment allocation, dues and immutable audit events | Very high | High | High | Decimal money, transaction design, tax/payment validation, permissions | Hypothesis, supported by documented competitor invoice workflow |
| P0 | Customer timeline and next-visit queue | High | Medium | Medium | Appointment and invoice events, consent | Hypothesis, supported by competitor CRM claims |
| P1 | Daily-close exception dashboard | High | Medium | Medium | Reliable billing events and audit log | Reasonable inference |
| P1 | Staff availability and transparent commission preview | High | Medium | High | Attribution, rule configuration, approvals | Hypothesis |
| P1 | WhatsApp-assisted confirmations/reminders with human handoff | High | Medium | High | Consent, templates/provider, delivery status and opt-out | Hypothesis; vendor claims show market expectation |
| P2 | Inventory receive/count/adjust and controlled service consumption | Medium-high | High | High | Product catalog, bills, units/recipes, approval flow | Hypothesis |
| P2 | Packages/memberships with redemption ledger | High | High | High | Ledger semantics, fraud controls, cancellation/refund policy | Hypothesis |
| P3 | AI receptionist with autonomous booking/rescheduling | Potentially high | High | Very high | Grounded availability/policies, consent, escalation, observability | Hypothesis; defer autonomy |

## Recommended MVP scope

The recommendation is a **single-branch pilot MVP**, deliberately narrower than a full salon suite:

1. Organization, branch, staff and service setup required for the pilot.
2. Appointment and walk-in calendar with explicit staff assignment, statuses and cancellation reason.
3. Minimal customer profile plus appointment/invoice timeline and staff-visible service notes.
4. Bill creation from completed services; configurable payment allocation; unpaid balance; printable/shareable invoice only after legal/payment validation.
5. Actor/time-stamped audit events for invoice edits/cancellations, payment changes and appointment changes.
6. Daily-close dashboard: sales/payment totals, open dues, cancelled/edited invoices and unresolved exceptions.
7. Manual follow-up/rebooking queue, before automated marketing.

### Explicit MVP exclusions

- Payment gateway, WhatsApp sending, AI booking, payroll, biometric attendance, tax filing, full inventory, supplier ordering, loyalty, memberships/packages, multi-branch transfers, marketing automation, advanced analytics and a customer mobile app.

These exclusions protect the first pilot from high-compliance, high-integration and ledger complexity. They are not statements that these functions lack market value.

## Differentiation hypotheses for India

| Hypothesis | Why it may matter | Validation needed |
| --- | --- | --- |
| Make daily close explainable, not just automatic | Owner trust may be constrained by corrections, cash/UPI splits and exceptions more than report availability. | Test prototype with owners using real anonymized day-close scenarios. |
| Offer transparent INR pricing and usage costs | Official DINGG India pages reviewed are quote-led; buyers may value predictability. | Pricing interviews and unit-economics model; confirm support/onboarding needs. |
| Design WhatsApp as an auditable work queue with human handoff | Indian customer communication often occurs in messaging, while silent automation errors harm trust. | Observe reception teams; test escalation and opt-out flows. |
| Explain staff commission from underlying events | Staff trust depends on line-level attribution and corrections. | Gather real commission rules/disputes from target salons. |
| Focus on fast onboarding from current records | Switching cost is a major barrier, and vendors publicly market migration/training. | Validate import quality, source formats and accountability for balances. |

## Architecture recommendations for Prompt 03 review

No architecture changes are approved by this document. When implementation is planned, assess: append-only audit-event strategy for money-sensitive actions; idempotency for messaging/payment callbacks; a tenant/branch context model; and a permission model for price/discount/void actions. These are recommendations for review, not a change to the approved architecture.
