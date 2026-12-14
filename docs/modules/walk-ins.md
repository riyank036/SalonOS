# Walk-ins module

## Scope and dependencies

Walk-ins depends on the verified tenant context, branch service catalogue, staff assignments and schedules, customer branch profiles, and the Appointments lifecycle. A walk-in is stored as an appointment with source `walk_in`; the queue is a small queue-specific record, not a second appointment or booking schema. `/walk-ins` is a receptionist workspace for creating an arrival, placing it in an unassigned waiting queue, assigning staff later, and opening the shared appointment detail workflow.

## Workflow and business rules

- A receptionist can confirm a walk-in immediately with eligible staff or add all selected service lines to the waiting queue without staff. A request cannot mix assigned and unassigned service lines.
- New walk-ins use the current branch-local time and begin in the appointment state `checked_in`. Service duration, buffer, price, currency, and order are snapshotted from the active branch offering.
- Immediate staff assignment checks current branch hours and each staff member’s branch assignment, service eligibility, working schedule, breaks, leave, and conflicting reservations. Staff time is reserved in the same transaction as the appointment and queue entry.
- An unassigned waiting queue entry does not reserve staff time. Assigning the queue entry later rechecks current availability and reserves the sequential service intervals and buffers transactionally. Service start is rejected while a service line remains unassigned.
- Queue states follow the shared appointment lifecycle: `waiting`, `assigned`, `in_service`, then `completed`; cancellation and no-show states are retained as history and removed from the active queue.
- Repeated create requests with the same actor, idempotency key, and payload return the original walk-in. Reusing a key for a different payload is rejected.
- Customer lists are limited to active customer links for the selected branch. The workspace sends customer names to the client but does not include contact details.

## Access and security

Server actions derive organization, branch, user, role, and membership from the verified tenant context. Submitted identifiers are validated and rechecked inside database routines. Organization and branch IDs are supplied to the routines only from the server-resolved context.

The `walk_in_queue_entries` table has RLS enabled. Authorized organization owners/admins, branch managers, and receptionists can read queue entries within their branch scope. Direct authenticated inserts and updates are revoked; queue creation and assignment run through narrowly granted database routines with pinned search paths. Stylists do not see the receptionist queue and cannot read an unassigned appointment; after assignment, existing appointment row scope permits the assigned stylist to progress their service. A database trigger prevents a service from starting while `staff_id` is null.

## Database changes

- `20261205001000_walk_in_queue.sql` makes appointment service staff nullable for the explicit waiting state, adds `walk_in_queue_entries`, its RLS policy and indexes, and transactional idempotent create/assignment routines.
- `20261205001100_appointment_service_assignment_guard.sql` blocks service start until an assigned staff member exists.
- Both migrations are applied to the local database. No parallel appointment, customer, staff, or tenant tables were introduced.

## Verification

The PostgreSQL suites pass 199 assertions across five suites. The appointment suite now contains 80 assertions, including immediate assigned walk-ins, unassigned queue creation, zero slot reservation before assignment, idempotency, branch and role restrictions, direct-write denial, assignment reservation, stylist scope, service progression, queue state sync, and cross-tenant isolation.

The Chromium journey verifies an owner can configure the tenant, staff member, service, and customer; a receptionist can queue an unassigned walk-in, assign an eligible staff member, and open the shared service lifecycle. It also covers appointment booking and simultaneous conflict rejection, authentication/onboarding, and two-tenant context tampering. The tested assignment result is asserted after server revalidation through persisted queue status and staff assignment.

Additional checks: 30 unit tests, 3 API tests, TypeScript, ESLint, and the Next.js production build pass. `supabase db lint --schema public --fail-on error` exits successfully; it reports only the existing unused-variable warnings for `setup_row`, `line_number`, and `actor_profile` in earlier routines. `supabase migration list` confirms local migrations through `20261205001100` are applied.

## Limitations

- The queue has no live wait-time estimate or prioritization controls beyond the database queue ordering field.
- New walk-ins begin at the current time; future slot search, staff suggestions with live availability, and a separate scheduling capacity view are not implemented.
- If no customer or enabled service exists, the page links the receptionist to the existing Customer or Services workspace instead of embedding those workflows.
- Operational dashboard metrics are documented in the [Operational Dashboard module](operational-dashboard.md). POS, invoices, payments, refunds, inventory, notifications, WhatsApp, and AI remain out of scope.

The shared appointment design, RLS policy approach, and status history are documented in [the Appointments module](appointments.md), [database schema](../architecture/database-schema.md), and [security architecture](../architecture/security-architecture.md).
