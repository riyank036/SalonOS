# Staff module

## Scope and dependencies

The Staff module extends the existing `staff_profiles` and `staff_branch_assignments` records used by service eligibility. It adds employee contact/job details, branch-specific recurring hours, breaks, weekly days off, and dated leave or availability exceptions. It depends on verified organization membership, branch scope, branch operating hours, RLS, and the Services module's staff eligibility records.

The `/staff` workspace uses server actions, server queries, Zod input validation, database RPCs for atomic multi-row changes, and the shared application shell. No appointment or payroll workflow is included.

## Access model

| Role | Staff data access |
| --- | --- |
| Organization Owner / Admin | Read and manage organization staff profiles and assignments; manage schedules and exceptions for organization branches. |
| Branch Manager | Read profiles visible at assigned branches; manage schedules and exceptions only at assigned branches. Cannot edit organization-wide profile/contact fields or assign staff across branches. |
| Stylist / Therapist | Read only a profile explicitly linked to their membership and its records in an authorized branch. The link is not an authorization grant. |
| Receptionist, Inventory Manager, Customer | No staff profile or contact-detail access through this module. |

Permissions come from the authenticated organization membership. The server derives organization and active branch from verified tenant context; submitted IDs are checked against that context and RLS. The `private.is_current_staff_profile` predicate is a boolean-only `SECURITY DEFINER` helper used by the linked-staff assignment policy to avoid recursive RLS; see [ADR-0009](../architecture/decisions/ADR-0009-staff-self-scope-rls.md).

## Business rules and records

- Employee profiles retain the existing organization identity and optional membership link. Email is normalized to lowercase; names, job title, email, and phone have server and database validation.
- A staff member is assigned to one or more branches through the existing date-effective assignment table. Assignment changes preserve old rows and end removed assignments using each branch's local date.
- A weekly schedule has exactly one rule per weekday for a staff member and branch. A save replaces all seven rules atomically. A weekly day off has no shift or breaks.
- Working shifts must fall inside that weekday's branch hours. Breaks must be ordered, non-overlapping, and contained within the staff shift. Branch-closed weekdays cannot be configured as working days.
- Leave, unavailability, and training are dated exceptions. The UI treats the end date as inclusive; the database stores branch-time-zone-aware timestamp intervals with an exclusive end. Timed entries require valid start/end times. All-day entries cannot include times. Staff assignment dates must cover the exception dates. Overlapping active exceptions are rejected; cancellation preserves the row and audit history.
- Marking staff inactive automatically deactivates their service eligibility. Active staff assignments to services remain managed in the Services workspace; the Staff workspace does not duplicate that workflow.
- Audit entries record actor, organization, branch, status, exception type, date range, and break count as appropriate. Contact fields and free-text leave reasons are excluded.

Schedule rules and dated exceptions are organization-owned and branch-specific, with composite tenant keys and foreign keys to the existing branch assignment. RLS is enabled, table grants are column-scoped, and access policies distinguish organization managers, assigned branch managers, and linked staff self-read. The migration sequence and schedule model are documented in [ADR-0008](../architecture/decisions/ADR-0008-staff-schedule-records.md).

## Verification

The Staff database suite verifies creation and normalized contact values, atomic branch assignment, assignment changes, seven-day schedules, break persistence and validation, branch-hours limits, all-day branch-local dates, overlapping exception rejection, owner/admin and branch-manager scope, receptionist denial, linked stylist self-read, cross-organization isolation, audit sanitization, and deactivation of service eligibility.

The Chromium scenario creates and edits an employee, confirms normalized contact display, saves a branch assignment, changes Monday hours and a break, creates all-day leave, and cancels it. The same journey retains the existing authentication, onboarding, service, and two-tenant/forged-context regression checks.

## Limitations and next dependencies

- Staff account invitations and membership/role provisioning are outside this module. Linking a staff profile to an existing membership is an administrator-controlled identity relationship.
- There is no employee self-service leave request or approval workflow; authorized managers record and cancel exceptions directly.
- Working hours and leave are not yet consumed by appointment availability or conflict detection. That integration belongs to the Appointments module.
- Staff-to-service eligibility is configured in Services, not in the Staff profile editor.
