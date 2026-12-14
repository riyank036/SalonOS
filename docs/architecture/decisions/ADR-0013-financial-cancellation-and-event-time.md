# ADR-0013: Financial cancellation amount and post-lock event time

- Status: Proposed; requires product/architecture acceptance before financial migrations.
- Date: 2026-12-05
- Clarifies: [ADR-0012](ADR-0012-financial-transaction-contracts.md) and its financial contract, without changing ADR-0005 or silently editing accepted ADR-0012.
- Background: [Financial implementation blueprint](../../implementation-plans/financial-implementation-blueprint.md).

## Context

Repository inspection confirmed that appointment service completion is tracked per `appointment_services` row and that no financial table or RPC exists. The accepted contract defines signed sale adjustments and derived customer balances but uses “full credit against the remaining obligation” for cancellation. That phrase can be interpreted as only the unpaid due, which would discard money already collected. PostgreSQL `now()`/`transaction_timestamp()` also reflect transaction start; a transaction blocked across midnight could persist a date inconsistent with when it acquired the financial lock.

## Proposed clarification

### Full cancellation

- `adjusted_charge = finalized_sale_total + SUM(prior signed sale adjustments)`.
- For a positive adjusted charge, a full cancellation appends `cancellation_adjustment = -adjusted_charge`, calculated while locking the sale.
- This sets adjusted charge to zero; it does not write off only due. The standard balance formula then exposes already collected, unpaid-to-customer funds as sale-level credit. The refund flow remains separately constrained by actual payment and adjustment capacity. The appointment service line remains settled and can never be resold.
- With sale ₹1,000, payment ₹600 and no prior adjustment, the cancellation adjustment is −₹1,000, leaving ₹600 customer credit. With prior adjustment −₹200, the current charge is ₹800, so the cancellation adjustment is −₹800; it is not −₹400 (outstanding due).
- If adjusted charge is already zero, this proposal does not equate that fact with a prior cancellation. Whether to reject cancellation, write a zero-value marker, or permit re-cancellation after a reversing adjustment remains unresolved; keep those cases disabled until owner approval.

### Event timestamp and branch date

- Lock the relevant source/business rows and acquire transaction-scoped advisory locks for all affected branch business dates in ascending date order.
- PostgreSQL `now()` and `transaction_timestamp()` are not event clocks for this purpose because they are fixed at transaction start. Capture one database `clock_timestamp()` after the locks are held; use that exact `event_at` for the financial record and its audit timestamp, and derive `business_date = (event_at AT TIME ZONE branches.time_zone)::date`.
- To choose the date lock without a midnight race: after source locks, read a candidate wall-clock time and acquire the sorted set of the source sale date plus candidate event date. After those locks are acquired, capture `event_at`. If the local date has advanced, acquire the newly required later date lock, recapture, and repeat until the derived event date is locked. If wall-clock adjustment moves time backward, abort and retry the whole transaction. All routines use this algorithm; date locking cannot be mixed with another ordering.
- Hold the branch row `FOR SHARE` while reading its time zone. The onboarding RPC validates against `pg_timezone_names`, but the branch table itself does not contain an IANA-zone check constraint. Financial routine rejects an invalid stored zone. Stored event dates are immutable; a future authorized zone change affects new events only.
- A close locks its selected branch date before reading the snapshot. A financial event that wins the lock first is included in the acknowledgement. An event that commits after an acknowledged close remains valid and is snapshotted as a post-close exception; a new reconciliation revision acknowledges it without editing the old revision.

### Refund self-approval

Project instruction for this blueprint expressly keeps refund self-approval denied, including in a one-person organization. Do not implement an override. This resolves the open implementation question in ADR-0012 for the requested MVP scope; retain ADR-0012 unchanged and update this ADR to Accepted only after reviewers confirm the formal reconciliation.

### Unresolved payment correction contract (not decided by this ADR)

The current API omits a replacement amount. Whether amount correction is in scope and whether reverse-only void is excluded require owner decision. Keep payment correction disabled until confirmed; this proposal does not add a field to accepted ADR-0012.

## Consequences

- Full cancellation, refund capacity, and customer-credit tests can be expressed without confusing due with total charge.
- A lock wait across midnight cannot stamp an event with transaction-start local date. Date advisory locks and post-close exception behavior remain intact, with ascending order and a recheck loop.
- Payment correction remains disabled until its amount semantics are confirmed. Manual payment collection does not depend on this command.
- No branch-wide financial mutex is required; date locks preserve concurrency between branches/dates, while row locks protect each sale, payment, adjustment and refund. Transactions touching multiple dates always acquire the date keys in ascending order.
- This ADR adds no tax, GST, wallet, cross-sale credit transfer, gateway, or payout automation capability.

## Verification required before implementation

- Review this proposal against accepted ADR-0005/0012, then update status only through normal ADR review.
- Test cancellation after partial payment, full payment, prior partial adjustment, prior adjustment reversal, and prior payout.
- Force a transaction to wait across branch-local midnight and verify exact event timestamps and dates; run concurrent close/write tests with independent database sessions.
- Verify the selected Postgres client/isolation level uses `READ COMMITTED` for the after-lock snapshot read; retry serialization/deadlock SQLSTATE with the same idempotency key.
- Resolve zero-adjusted-charge cancellation lifecycle.
- Confirm payment correction amount and whether reverse-only void is out of scope.

## Links

- [ADR-0005](ADR-0005-financial-records-and-audit.md)
- [ADR-0012](ADR-0012-financial-transaction-contracts.md)
- [Database schema](../database-schema.md)
- [API specification](../api-specification.md)
- [Security architecture](../security-architecture.md)
