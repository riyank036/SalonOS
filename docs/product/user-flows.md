# Main User Flows

Status: proposed. These are interaction-independent flow contracts, not UI designs.

## F1: Front desk appointment to checkout (MVP)

1. Receptionist selects an assigned branch context.
2. Find/create customer; system suggests possible duplicates without merging records.
3. Add requested services, duration and eligible staff; server checks branch, service eligibility, business hours and exclusive-staff conflict.
4. Create appointment in `booked`; record source and optional internal note.
5. At arrival, authorized user checks in; staff performs service and marks assigned service complete.
6. Once the appointment and all service lines are complete, receptionist creates or resumes the single sale draft for that appointment. The server sources every line, staff attribution, customer and price snapshot from existing records; duplicate settlement is prevented by database constraints.
7. Apply a policy-authorized fixed or percentage discount with deterministic line allocations. An over-self-ceiling discount needs another authorized approver; an unconfigured policy denies discounts.
8. Finalize the sale and allocate its original branch-specific internal invoice reference in one transaction. The total and invoice are durable; an unpaid remainder is a derived due.
9. Record one or more manual tender allocations in separate idempotent transactions. Each allocation is limited to current due; cash, UPI-recorded, card-recorded and other methods do not represent gateway settlement.
10. Show the immutable invoice record, optional manual follow-up/rebooking task and day-close inclusion.

**Failure handling:** duplicate submit must be idempotent; unavailable/conflicting assignments require a corrected selection; no finalization occurs on an unreconciled total; rolled-back invoice allocation consumes no reference; same key with a different request is rejected.

## F2: Walk-in

1. Receptionist selects branch and creates/fetches customer.
2. Selects services and staff or places the visit in an explicit unassigned queue.
3. System creates a `walk_in` appointment with the same lifecycle and audit requirements as a booked appointment.
4. Continue through F1 from check-in. A walk-in is not a bypass around capacity, money or customer rules.

## F3: Cancel/reschedule

1. Authorized actor requests a reschedule or cancellation for an appointment in an allowed state.
2. Server records old/new timing or cancellation reason and actor in the same transaction as state change.
3. A future notification is an independent, idempotent integration job; failure to notify does not silently revert the appointment change.

## F4: Financial correction / refund record

1. Authorized actor opens a finalized sale/invoice and selects a credit/debit correction, full cancellation credit, payment correction, refund request against an authorized credit and original payment, or controlled invoice reissue.
2. Provides required reason; server verifies capability, branch scope, independent refund approval, source/payment limits and current financial state.
3. Server appends linked immutable adjustment/payment/refund/invoice evidence and audit event atomically. Outstanding due and customer-credit/refund amounts are derived from the resulting event records; a payout consumes existing credit and cannot exceed it or the original payment.
4. An approved refund is only intent/reserved capacity. An authorized operator separately records each confirmed manual payout; no payment provider is called. A corrected or cancelled sale never releases its completed service lines.

## F5: Daily close (MVP)

1. Owner or branch manager selects assigned branch and business date.
2. System summarizes finalized sales, discounts/adjustments, payments by manual method, derived dues/credits, refunds by request/approval/payout state, cancellations and exceptions.
3. User appends a close reconciliation snapshot and acknowledgement for the branch-local date; it does not prevent later activity or overwrite earlier snapshots.
4. Later changes to that business date remain visible as post-close exceptions until a later reconciliation revision acknowledges them.

## F6: Stylist service work

1. Stylist views own current/upcoming assigned services for selected allowed branch.
2. Views minimal permitted customer/service notes, starts or completes service and enters allowed service note.
3. Request for rebooking/follow-up becomes a task; stylist cannot finalize payment or change invoice totals.

## F7: Future AI-assisted messaging

1. Customer message is tied to verified organization/branch and consented channel.
2. Assistant retrieves only approved scoped data and proposes a reply or booking option.
3. A human/deterministic policy confirms durable booking/message action; uncertainty escalates.
4. Record action, data references and override without retaining unnecessary sensitive content.

See [PRD](PRD.md) for scope and [security architecture](../architecture/security-architecture.md) for enforcement.
