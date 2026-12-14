# User Roles and Permission Model

Status: role model proposed; financial role/capability contract accepted in [ADR-0012](../architecture/decisions/ADR-0012-financial-transaction-contracts.md) and implementation details in the [financial blueprint](../implementation-plans/financial-implementation-blueprint.md). Current project direction denies refund self-approval for all MVP users, including sole finance users; proposed ADR-0013 records that clarification without editing ADR-0012. Roles grant capabilities; they do not bypass organization or branch scope. Permissions are evaluated server-side for every action and reinforced by RLS.

## Scope model

- **Organization scope:** data/configuration for the organization and all branches, subject to role permission.
- **Assigned branch scope:** only branches explicitly assigned in `organization_memberships`; no inferred access from job title.
- **Own-assignment scope:** a stylist/therapist sees only their own assigned work unless separately granted a branch capability.
- **Customer scope:** a customer sees only customer-facing records bound to their verified identity and organization/branch context; customer portal is future scope.

## Role matrix

| Role | Scope | Permitted actions | Explicitly restricted |
| --- | --- | --- | --- |
| Organization Owner | Organization-wide | All financial read/write, sale, invoice, payment, correction, refund request/approval/withdrawal/payout, daily-close, financial audit, and policy-management capabilities across the organization. | Cannot bypass RLS/service safeguards or use service keys from the browser. Cannot approve their own refund request. Refund decision/payout remain disabled pending policy decisions. |
| Organization Admin | Organization-wide, excluding owner-only identity/ownership controls | Same operational financial capabilities as Owner, subject to configured organization financial policy; manage transactions, approvals, all-branch close/reporting and financial audit. | Cannot transfer ownership, remove the last owner, or use unconfigured discounts. Cannot approve their own refund request. Refund decision/payout remain disabled pending policy decisions. |
| Branch Manager | Assigned branch(es) | Branch-scoped sales/invoice/payment read, checkout, policy-limited discounts and approvals, payment corrections, sale adjustments/cancellation, refund request/approval/withdrawal/manual payout and daily close. | Cannot access another branch, edit organization-wide financial policy, or read financial audit by default (current RLS is Owner/Admin only). Cannot approve own refund request. Refund decision/payout remain disabled pending policy decisions. |
| Receptionist | Assigned branch(es) | Read branch sales/invoices/payment state needed for checkout; create/update resumable draft and finalize completed appointments; record manual payment allocations; apply/approve a discount only within the configured receptionist self-approval ceilings; view customer history and create follow-ups. | No policy changes, discount approvals above self ceiling, payment correction, sale adjustment/cancellation, refund request/approval/payout, daily close, financial audit, cross-branch data or organization-wide configuration. |
| Stylist / Therapist | Own assignment within assigned branch(es) | View own schedule/assigned customer service context; start/complete assigned services; add permitted service notes; request rebooking. | No financial records or capabilities by default. |
| Inventory Manager | Assigned branch(es) | Future: products, suppliers, receiving, counts, adjustments and stock reports; view needed service consumption. | No MVP financial capabilities or sales/payment access unless a later approved role decision grants narrowly scoped access. |
| Customer | Own identity and permitted organization relationship | Future: view/book/reschedule own appointments, receive/opt out of messages, view allowed invoice/loyalty data. | No MVP financial, audit, staff, other-customer, internal-note, report, or tenant-context access. |

## Permission composition

Roles are templates. A server-side policy check requires all of:

1. authenticated actor (or separately verified customer actor);
2. active organization membership;
3. requested organization equals membership organization;
4. role capability for the action;
5. branch assignment where the resource/action is branch scoped;
6. resource ownership/assignment constraints where applicable.

Use explicit named capabilities rather than hard-coding role names in business logic. The financial capability contract, to be added centrally to `src/modules/identity-access/domain/permissions.ts` during implementation, is:

- `financial.sale.read`, `financial.sale.draft.create`, `financial.sale.draft.update`, `financial.sale.finalize`
- `financial.invoice.read`, `financial.invoice.reissue`
- `financial.discount.apply`, `financial.discount.approve`, `financial.policy.manage`
- `financial.payment.read`, `financial.payment.record`, `financial.payment.correct`
- `financial.adjustment.create`
- `financial.refund.request`, `financial.refund.approve`, `financial.refund.payout.record`
- `financial.daily_close.read`, `financial.daily_close.acknowledge`, `financial.audit.read`

These are documentation contracts only; no source permission or database grant is changed in this planning phase. Every capability also requires active organization membership, the requested branch assignment (except organization-wide Owner/Admin scope), and resource linkage. A role never bypasses RLS.

## Financial policy and authorization rules

- `financial_discount_policies` is organization-scoped and has role-specific hard caps and self-approval ceilings for both percentage and INR amount. Owner/Admin may configure it; each change requires a reason and an audit event. Branch Managers may approve within caps but cannot change policy.
- A discount is allowed only when both amount and percentage limits pass. At/below both self-approval ceilings, an authorized actor may apply and approve it; both actor IDs are recorded. Above either self ceiling, require a different approver with `financial.discount.approve`; above either hard cap or with missing policy configuration, reject. Numeric defaults are intentionally unset, so no discount works until an Owner/Admin configures the caps.
- Receptionists can finalize checkout and record tender within the sale's derived due; they cannot overpay, correct payment records, or create/approve refunds or post-finalization adjustments.
- Refund requester and approver must be different users. Branch Manager can request/approve within scope for different actors; Owner/Admin can approve across branches. The amount an approver may approve and whether payout actor may overlap requester/approver are unresolved; keep refund decision/payout disabled until approved. A payout is recorded only after approval and a human confirms manual payout. No gateway call is implied.
- Invoice reissue requires the appropriate capability, an adjustment/credit-note record, a reason, and a new branch reference. The original document remains immutable and linked.
- `financial.audit.read`: Owner/Admin can inspect organization-wide financial audit events; Branch Manager only events for assigned branches. Receptionist and other roles cannot read financial audit history. Add a narrow financial-event branch policy to existing `audit_logs` only during migration; preserve its current owner/admin policy.
- No refund self-approval override exists in the MVP, including for a sole active finance user. The current task makes this a binding implementation requirement; ADR-0012 remains unchanged.

## Separation-of-duty rules

- A user cannot approve their own privileged role elevation.
- A finalized sale’s author cannot silently rewrite it; correction workflows require explicit reason/audit and, where configured, manager approval.
- A cashier/receptionist may be configured with a discount threshold; larger discounts require branch manager or organization-level approval.
- Service-role/database-administration credentials are not application user roles and cannot be represented in membership rows.

## Acceptance criteria

- Cross-organization and unassigned-branch reads/mutations return no data or a safe authorization response, regardless of UI state.
- A stylist cannot enumerate non-assigned customer records or access invoices/payments.
- An owner can inspect audit data across organization branches; a branch manager sees only assigned branches.
- Removing/deactivating a membership prevents new access immediately according to session/authorization policy; session revocation behavior is documented and tested.
