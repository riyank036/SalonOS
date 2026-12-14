# API and Server Contract Specification

Status: proposed for unimplemented modules. The technical implementation contract is [the financial implementation blueprint](../implementation-plans/financial-implementation-blueprint.md). Accepted [ADR-0012](decisions/ADR-0012-financial-transaction-contracts.md) is unchanged; cancellation/time behavior is further proposed in [ADR-0013](decisions/ADR-0013-financial-cancellation-and-event-time.md). No financial route or handler is implemented.

## Boundary

The Next.js application is the server API boundary. Use server actions for same-origin, form-oriented mutations where their contract is clear; use versioned route handlers under `/api/v1` for programmatic consumers, webhooks, integrations and customer-facing future surfaces. Both call the same application use cases and authorization layer—neither bypasses policy.

## Contract conventions

| Concern | Contract |
| --- | --- |
| Authentication | Server resolves authenticated user from Supabase session; never accepts a user ID supplied by client as authority. |
| Tenant/branch context | Request declares `organizationId`/`branchId` only as selectors. Server verifies active membership, capability and branch assignment before use. |
| Format | JSON request/response for route handlers; typed form data translated to validated commands for server actions. ISO 8601 timestamps, UUID identifiers, and canonical decimal-string money values (never binary floating-point request values). |
| Errors | Stable machine code plus safe message, correlation ID and field-level validation errors where safe. Do not disclose hidden tenant/resource existence. |
| Idempotency | Required for every financial mutation and external webhook. Store a key scoped by organization, branch, authenticated actor, and command with a canonical request fingerprint and committed result. Exact retry returns the result; key reuse with a different request conflicts. Failed transactions do not consume the key. |
| Versioning | `/api/v1`; additive changes preferred. Breaking changes require explicit deprecation/migration plan. |
| Pagination | Cursor-based with server-scoped filters and max page size. Never accept unrestricted organization/branch override. |
| Concurrency | Use optimistic version/updated-at check for editable setup resources; use transactions/locks/idempotency for financial and status-transition operations. |

## Initial internal resource contracts

These names describe contract families, not promise of routes.

| Resource family | Commands | Authorization / invariants |
| --- | --- | --- |
| Context | `GET organization context`, `GET allowed branches` | Active membership only; server returns allowed scope rather than client asserting it. |
| Setup | create/update/archive branch, service/category, staff assignment, business hours | Organization/branch capabilities; archive is preferred to delete when referenced. |
| Customers | search/create/update customer; create scoped note; create follow-up | Customer fields validated; normalized identifiers; PII read/write capability and branch context enforced. |
| Appointments | create/reschedule/cancel/check-in/start/complete appointment; create walk-in | Valid state transition, staff eligibility, branch hours/conflict and cancellation reason. |
| Sales | create/resume one appointment-bound draft, edit draft discount, finalize sale and original invoice, reissue linked invoice document | Only completed appointments and all completed source lines; one sale per appointment, one source service line per sale; server snapshots prices/staff; amount reconciliation, branch counter, idempotency and same-transaction audit. |
| Discounts | set organization discount policy, apply fixed/percentage discount, approve discount | Owner/Admin configure one organization-wide per-role policy; server selects it from authenticated membership, not branch or client role; missing role policy denies; over-self-ceiling requires another authorized actor; both amount and effective-percent caps apply; line allocations sum exactly to approved total. Reason-content and independent-approver cap interpretation require approval before discounts are enabled. |
| Payments | record manual split/partial allocation, correct mistaken payment entry by reversal+replacement | Cash/UPI-recorded/card-recorded/other; sale lock and derived due; reject overpayment; payment and audit/idempotency are atomic. No gateway action. |
| Adjustments | issue linked credit/debit/cancellation adjustment | Finalized sale and source documents immutable; reason and authorization required; full cancellation never releases completed appointment-service lines. |
| Refunds | request, approve/reject, record manual payout | Request links one original payment and same-sale authorized credit/cancellation adjustment; requester cannot approve own request; approval reserves both unused credit and refundable payment capacity; lock and enforce cumulative caps; distinguish intent from paid payout. No external payout is initiated. |
| Daily close | read branch/business-date reconciliation, acknowledge/reconcile a new revision | Branch-local date; derive from immutable sales/payment/adjustment/refund events; later activity remains visible as a post-close exception; a close never blocks later valid operations. |
| Audit | query filtered material events | Owner/Admin organization scope; Branch Manager audit read is denied unless a separate narrow policy is approved. No raw secrets/sensitive payloads. |

## Operational dashboard read

`/dashboard` is a server-rendered read surface; it does not add a separate HTTP API route. The application query requires `appointment.manage`, derives organization and branch from the authenticated tenant context, and reads appointment rows under their current RLS policies. Its staff availability card calls the authenticated `get_branch_staff_availability` RPC, which returns branch-scoped counts only; the implementation boundary is documented in [ADR-0011](decisions/ADR-0011-branch-staff-availability-aggregate.md). Metric definitions and excluded financial values are documented in the [Operational Dashboard module](../modules/operational-dashboard.md).

## Command envelope example (logical)

```json
{
  "organizationId": "uuid-selector",
  "branchId": "uuid-selector",
  "idempotencyKey": "required-uuid-for-every-financial-mutation",
  "data": { "validated-command-fields": "..." }
}
```

The server ignores any actor, role, capability, tenant ownership, total or price field that must be derived from trusted state. A response includes resource ID, version/status and correlation ID; it does not echo secrets or unnecessary PII.

## Financial command contract

These are application use cases, not a commitment to expose every command as a public HTTP endpoint. Same-origin cashier workflows may use server actions; an external/programmatic surface must use the versioned route-handler boundary and call the same application use case. All financial amounts cross JSON/form boundaries as canonical decimal strings and responses return decimal strings plus `currency: "INR"`. RPC parameters for caller-supplied money/rates must be `text` and validated before casting: amounts use `0.00` paise format (no sign, exponent, comma, whitespace, leading zeroes, or excess scale); percentage uses exactly four fractional digits and is then range-checked. Do not accept `numeric(19,2)` RPC parameters for untrusted values because PostgreSQL may round excess scale before function validation.

1. `createOrResumeSaleDraft(appointmentId)` derives customer, branch, currency, all completed service lines, staff, and price snapshots from the authenticated database state. Client-submitted totals, customer IDs, staff attribution, currency, description, and price are ignored/rejected. The appointment and every service line must be completed. The unique appointment sale and unique appointment-service line constraints are authoritative.
2. `setDiscountPolicy(role, limits, reason)` is Owner/Admin-only and writes organization-wide role limits through a versioned, audited command. `updateDraftDiscount(saleId, kind, inputValue, reason)` accepts fixed INR amount or percentage. It derives actor role and active policy server-side, checks hard caps and self-approval ceilings transactionally, and writes deterministic line allocations. An over-self-ceiling discount has a separate approval command by another authorized actor; the approver-role cap rule remains a proposed policy interpretation in the blueprint.
3. `finalizeSale(saleId)` locks and revalidates the draft, appointment, source lines, discount, and branch invoice counter. It recomputes line totals, discount allocation, tax (zero in MVP) and total in PostgreSQL numeric arithmetic; creates the immutable sale/invoice document and audit record atomically. Payments are separate subsequent commands; an unpaid sale is valid and produces a derived due.
4. `recordPayment(saleId, method, amount)` requires `Idempotency-Key`, locks the sale, recalculates `raw_balance = finalized_total + signed_adjustments - effective_payments + completed_refund_payouts`, then rejects amount above `max(raw_balance, 0)`. Effective payments exclude corrected/reversed entries. The corresponding customer credit is `max(-raw_balance, 0)`; approved unpaid refunds reserve capacity without changing balance. Multiple calls with different keys support split/partial tender.
5. Proposed `correctPayment(paymentId, replacementMethod, replacementAmount, reason)` is a manager/Owner/Admin operation that writes a full reversal and replacement record atomically. `replacementAmount` is required because the existing contract's method-only signature cannot correct amount errors. The command is disabled pending confirmation whether amount correction is intended and whether reverse-only void is excluded. It is rejected after an approved/paid refund references the original; pending refund requests must be withdrawn first. It does not record or imply cash movement.
6. `createRefundRequest(paymentId, creditAdjustmentId, amount, reason)` creates intent only and requires an authorized same-sale credit/cancellation adjustment. It validates current capacity but does not reserve it; approval rechecks under locks. `decideRefundRequest(refundRequestId, approve|reject, reason[, approvedAmount])` requires an authorized actor other than requester and reserves capacity on approval. The API does not specify partial approval; recommended MVP behavior is all-or-nothing approval of the immutable request amount, requiring owner confirmation before enabling decisions. If owner selects partial approval, the versioned command must accept `approvedAmount`. `withdrawRefundRequest(refundRequestId, reason)` releases any unpaid reservation while preserving prior payouts. `recordRefundPayout(refundRequestId, method, amount, reason)` records operator-confirmed partial/full manual payout and never calls a provider. Its cap is the minimum of this request's remaining approved amount and the capacity available after subtracting reservations belonging to *other* requests; this request may consume its own reserved amount. Requester/approver/payout-actor overlap is unresolved; keep payout disabled until owner approval. The payout consumes existing customer credit; it does not create a second credit.
7. `createSaleAdjustment(saleId, invoiceId, type, amount?, reason)` appends a signed credit/debit/cancellation adjustment. Client must not supply a full-cancellation amount: under the sale lock, the database derives `-current_adjusted_charge`, not unpaid due. This interpretation is proposed in ADR-0013 and is not ready for implementation until accepted. `reissueInvoice(invoiceId, reason)` allocates a new reference and appends a successor document. A financial-value change requires a linked adjustment; clerical-only reissue preserves exact amounts and is linked by its invoice predecessor and audit event. The prior invoice is retained.
8. `acknowledgeDayClose(branchId, businessDate)` locks the branch date, calculates and records a typed immutable reconciliation snapshot. A later acknowledgement appends a revision. Any subsequent activity affecting that date is retained and queryable as a post-close exception.

Financial mutation contracts do not accept an event `businessDate`: proposed ADR-0013 derives it from one post-lock database `clock_timestamp()` and branch `time_zone`, not transaction-start `now()`/`transaction_timestamp()`. A transaction waiting across midnight rechecks and locks any newly affected later date in ascending order. The close command may select only a past or current branch-local date; future dates are rejected. Any command affecting an earlier sale and current event date locks both dates in sorted order.

Every financial mutation carries an idempotency key and correlation ID, including draft changes, discount approval, finalization, payments, corrections, refund transitions/payouts, adjustments, reissue and each close revision. `organizationId`/`branchId` remain selectors only; server context is authoritative. Stable safe error codes include `FINANCIAL_IDEMPOTENCY_CONFLICT`, `APPOINTMENT_NOT_COMPLETED`, `SERVICE_LINE_ALREADY_SETTLED`, `DISCOUNT_POLICY_UNCONFIGURED`, `DISCOUNT_APPROVAL_REQUIRED`, `SALE_ALREADY_FINALIZED`, `PAYMENT_EXCEEDS_DUE`, `REFUND_EXCEEDS_AVAILABLE`, and `FINANCIAL_SCOPE_DENIED`. Do not reveal another tenant's resource existence.

## Financial transaction and test contract

Financial transaction locks, event timestamps and date-boundary semantics are specified in the [implementation blueprint](../implementation-plans/financial-implementation-blueprint.md). In short, all routines use a consistent parent-to-child row-lock order, then ascending transaction-scoped organization/branch/date advisory locks; exact event time is captured after locks. The audit event and idempotency result are written in the same transaction. A unique invoice number, appointment sale, service source claim, and scoped idempotency key are final race guards. A serialization/deadlock retry reuses the original key and fingerprint; a different payload with that key fails.

Required database/API tests prove atomic rollback (including audit and invoice counter), exact retry, fingerprint mismatch, simultaneous finalization of one appointment (one sale/settlement only), unique branch sequence under concurrent invoice issue, invoice-number retention after cancellation/reissue, overpayment under concurrent payment calls, discount cap/approval and allocation rounding, payment correction history, cumulative refund reservations/payout limits against both credit and original tender, independent refund approval, post-close event visibility/reconciliation revision, and cross-org/unassigned-branch denial for each financial resource.

## Validation requirements

- Define runtime schemas at every trust boundary: route parameters, query filters, headers, JSON/form body, webhook payload and background-job payload.
- Validate UUIDs, enum/status transitions, length/character limits, time-zone-safe date/time, currency consistency, monetary precision/range and reason fields.
- Recalculate sale totals and permission-sensitive pricing from trusted server data; never trust client-provided totals.
- Apply payload/body limits, pagination limits and rate limits appropriate to threat/risk once hosting controls are selected.

## Webhook contract (future)

1. Receive provider request at an integration-specific route with raw-body signature verification before JSON parsing when provider requires it.
2. Verify timestamp/nonce/replay rules, provider event ID and configured connection identity.
3. Persist a deduplicated `webhook_receipt` before/with safely queued handling; return provider-compatible acknowledgement only after required durable step.
4. Resolve tenant from server-side integration connection, never from untrusted payload organization/branch fields.
5. Process through idempotent application command with a narrow capability/context; store outcome and safe error classification.

## Background job contract (future)

- Outbox/job payload contains a schema version, entity references, organization/branch context, correlation ID and idempotency key—not a broad user session or service secret.
- Worker re-authorizes context and loads current permitted state; it does not trust stale serialized role/branch claims.
- Retries distinguish retryable external failure from validation/authorization failure; use bounded backoff and a visible failure state.

## Testing contract

- Unit tests: schemas, totals, status transitions, capability policies.
- Integration tests: RLS denial, cross-tenant/branch attempts, transaction rollback, idempotency and audit/outbox atomicity.
- API tests: authentication/error shape, validation, sensitive-field redaction, webhook replay/signature failures.
- Playwright: authorized role journeys for receptionist, stylist, manager and owner; assert server-enforced denial rather than hidden UI only.

See [security architecture](security-architecture.md), [database schema](database-schema.md) and [user flows](../product/user-flows.md).
