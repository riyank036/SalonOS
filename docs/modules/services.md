# Services module

## Scope

This first operational module manages organization-wide service categories and definitions, branch-specific availability and optional price/duration overrides, and the providers eligible to perform a service at the active branch. It reuses the existing organization, branch, membership, capability, audit, and category structures.

The small `staff_profiles` and `staff_branch_assignments` foundation supports provider eligibility. Employee contact fields, staff account invitations, full weekly schedules, breaks, holidays, and leave management belong to the Staff module and are not represented as complete here.

## Business rules

- Service categories and service definitions belong to one organization.
- A service must reference a category in that same organization. The application only offers active categories for new and updated active service definitions.
- A service has a decimal-safe base price, currency inherited from its organization, duration from 1 to 1,440 minutes, buffer from 0 to 240 minutes, and active/inactive status.
- A branch service row controls branch availability and may override price and duration. A blank override inherits the organization-wide definition.
- A branch manager can change availability and overrides only for an assigned branch. Only an owner or admin can change organization-wide definitions or create provider profiles.
- Providers are eligible only while active, assigned to the branch, and attached to an enabled active service. Disabling branch availability deactivates provider eligibility in the same transaction.
- Enabling an inactive service is rejected. Service creation inserts both the organization service and its first branch availability atomically.
- Financial amounts remain decimal strings at application boundaries and PostgreSQL `numeric(19,4)` in storage; no binary floating-point conversion is used.

## Security and data integrity

Price reads cast PostgreSQL numeric values to text at the PostgREST boundary, preserving exact decimal strings through JSON serialization ([PostgREST column casts](https://docs.postgrest.org/en/stable/references/api/tables_views.html#casting-columns)).

Every new table is organization-owned and has explicit RLS. Branch tables carry both `organization_id` and `branch_id`, with composite foreign keys. Server actions derive tenant and branch IDs from verified tenant context and check capabilities. Catalogue RPCs use `SECURITY INVOKER`; row policies and database constraints remain effective for direct API requests. Database audit triggers are defined by [ADR-0007](../architecture/decisions/ADR-0007-catalog-change-audit.md).

## Verification

The database test covers organization isolation, branch-manager scope, receptionist denial, actor-safe audit writes, exact numeric storage, provider eligibility, disable behavior, and database price/duration constraints. Playwright covers category, service, override, and provider assignment workflows through the application. Unit schemas cover price syntax, duration/buffer limits, branch overrides, and duplicate provider IDs.

## Known dependencies and limitations

- Full staff scheduling is delivered by the later Staff module; provider eligibility is not yet schedule-based.
- Service availability here means the branch offers the service. Appointment-level date/time availability depends on branch business hours, staff schedules, leave/breaks, and the appointment booking rules.
- There is no service deletion operation. Inactivation and category archiving preserve historical references.
