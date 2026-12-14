# ADR-0005: Preserve financial changes as immutable records

- Status: Accepted
- Date: 2026-12-02

## Context

The MVP includes manual payment allocation, dues, invoice cancellation/correction/refund records and daily-close exceptions. Research identifies trust in cash/UPI splits, corrections and commission attribution as a core owner problem. Mutable finalized records would make reconciliation and audit unreliable.

## Decision

Use decimal-safe money values, server-side recalculation and transactional finalization. Treat finalized sales, invoice lines, payments and audit events as immutable. Model cancellation, discount correction and refund as explicit append-only records with an actor, reason, timestamp and correlation ID. The MVP records manual payment events only; it does not invoke a payment provider or claim tax compliance.

## Consequences

- Queries derive current balances and daily-close exceptions from controlled events.
- Schema and API work needs idempotency, authorization thresholds and transaction/rollback tests.
- Future tax, gateway, package and commission modules must integrate through the financial event model rather than mutate history.

## Links

- [Database schema](../database-schema.md)
- [API specification](../api-specification.md)
- [Security architecture](../security-architecture.md)
