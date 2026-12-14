# Customer CRM module

## Scope and routes

The first CRM increment supports branch-scoped customer discovery and registration, profile contact preferences, preferred staff when the actor can read staff profiles, branch notes, and append-only communication consent events.

- `/customers` lists and searches customers linked to the active branch. Search is limited to 50 results and supports normalized name/email prefixes and phone digits. Status can be filtered.
- `/customers/[customerId]` displays the branch profile, permitted notes, and consent history.
- Mutations use validated same-origin server actions. There is no public customer API endpoint.

Appointment and service records now exist, but the CRM history query and presentation for last/upcoming visit and visit frequency have not been implemented. The follow-up task workflow is also outstanding. Spending remains unavailable until verified financial records exist. The screens show explicit unavailable/empty explanations and do not use fixture values.

## Identity, ownership, and duplicate handling

`customers` is organization-owned identity data. `customer_branch_profiles` links a customer to a branch and stores branch-specific preferred staff and preferred contact channel. The composite foreign keys keep customer and branch records within the same organization.

Email and phone are normalized server-side and protected by partial unique indexes within an organization. The application performs a duplicate preflight and explains a possible match; it never merges records automatically. Database uniqueness remains authoritative for concurrent submissions. An authorized user must intentionally link a known customer to another branch; branch staff cannot attach an unseen organization-wide identity. See [ADR-0010](../architecture/decisions/ADR-0010-customer-identity-and-branch-access.md).

Customer identity fields are shared between branches only after the customer has an authorized branch profile. An update to a linked customer's organization-wide contact details is therefore visible to other branches where that same identity has already been linked.

## Access and privacy

Organization owners and admins have organization-wide CRM capability. Branch managers and receptionists can manage records linked to assigned branches. Stylists and therapists do not have customer search/profile capabilities by default. Staff preference fields are returned only when the actor also has `staff.read`.

PostgreSQL RLS is enabled for `customers`, `customer_branch_profiles`, `customer_notes`, and `customer_consents`; application access also requires server-derived membership, capability, and active branch context. Narrow authenticated RPCs create/link/update customer records and write read-audit entries. Definer functions use an empty `search_path`, derive the actor from `auth.uid()`, and validate membership, role, branch access, and customer/branch linkage.

Notes have a type and explicit branch, organization, or restricted visibility. This increment writes branch notes. Consent is recorded per communication channel and purpose as immutable grant/revoke events; it does not send messages. Read and change audit events refer to the customer ID and omit contact values, note text, and consent evidence. Customer rows and linked records use restrictive deletion behavior; inactive status preserves history and references.

## Database and validation

Migration `20261205000600_customer_crm.sql` adds:

- `customers` with normalized contacts, organization-scoped unique phone/email indexes, and organization/status/name indexes.
- `customer_branch_profiles` with a branch/customer primary key, contact-channel preference, and optional branch-assigned preferred staff.
- `customer_notes` with scoped visibility, typed content, and customer history indexes.
- `customer_consents` with append-only grant/revoke status and a current-event lookup index.
- Contact normalization and profile/consent consistency triggers, operation-specific RLS policies and grants, audit triggers, scoped customer creation/update/link/search routines, and customer access-read auditing.

Server schemas validate names, email, phone, status, search length, note content and type, consent channel/purpose/evidence, preferred contact channel, and selected staff IDs. Database constraints and RPC checks repeat integrity and tenant/branch checks at the persistence boundary.

## Verification

Customer-specific coverage includes unit schema tests, pgTAP tests for contact normalization/uniqueness, consent immutability, branch and tenant scope, read-audit sanitization, and role boundaries, plus the shared Playwright journey for create, duplicate prevention, profile preferences, notes, and consent. The full CRM gate passed locally on 2026-12-05. See [project progress](../project-progress.md) for commands and totals.

No production database, customer data, or messaging integration was used.
