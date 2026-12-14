# ADR-0010: Organization-wide customer identity with branch-gated access

- Status: Accepted
- Date: 2026-12-05

## Context

The approved schema treats a customer as one organization-owned identity that may intentionally be used at more than one branch. Receptionists and branch managers must not gain access to other branches' customers merely because they share that organization. The CRM stores contact details, notes, and consent history, so reads and writes need explicit scope and audit evidence.

## Decision

Store contact identity in `customers` with partial unique indexes for normalized email and phone per organization. Store a separate `customer_branch_profiles` row for every branch that may use that customer. Branch roles can read a customer only when a profile links the customer to a branch they can access. Only organization owners/admins can link an existing customer to another branch. Branch workers create a new customer together with its first branch profile through an actor-checked transaction.

Keep preferences on the branch profile, notes as separately scoped records, and consent changes as append-only events. Log customer search/detail reads by customer ID in the existing audit log without copying contact values, note text, or consent evidence into audit details. Appointment, service history, visit count, and spending summaries will be derived only from their later source modules.

Use a few narrowly scoped `SECURITY DEFINER` functions for atomic creation/update, intentional branch linking, and access audit insertion. Each uses an empty `search_path`, is executable only by `authenticated`, derives the actor from `auth.uid()`, and checks active membership, capability role, branch access, resource linkage, and active branch state before writing. Search remains `SECURITY INVOKER` and relies on RLS.

## Consequences

- Duplicate identifiers are prevented per organization by database constraints, including simultaneous requests. Duplicate detection is a suggestion and never merges records.
- Branch roles can search and manage records linked to their branch only. Customer identity is shared only after an authorized organization-level link.
- Contact identity is organization-wide; an authorized branch worker can update it for a linked customer, and that update is visible at other intentionally linked branches.
- Consent and notes are auditable without copying raw PII or note content to the audit log. Consent revocation is an additional event; past rows cannot be edited or deleted by application roles.
- No appointment or sale tables are created here. History, last/upcoming visit, visit frequency, and spending remain unavailable until their authoritative modules exist.
- The migration follows the current [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security), including least-privilege grants, operation-specific policies, and pgTAP policy tests (accessed 2026-12-05).
