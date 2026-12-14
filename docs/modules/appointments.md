# Appointments module

## Scope and dependencies

The Appointments module depends on the verified identity and tenant context, Services branch offerings and staff eligibility, Staff branch assignments and schedules, and Customer branch profiles. It adds a branch-local day schedule, appointment booking and detail views, lifecycle actions, and server-side availability validation. The later [Walk-ins module](walk-ins.md) reuses the appointment lifecycle and permits unassigned service lines only while they remain in the explicit waiting queue. The operational dashboard remains separate; this module adds no sales, payment, or revenue behavior.

The `/appointments` and `/appointments/[appointmentId]` routes use server queries, server actions, Zod input validation, PostgreSQL routines, and the shared application shell. The server derives organization, branch, role, and actor from authenticated context. Submitted customer, service, staff, appointment, date, and time values are revalidated against that context and database state.

## Booking and availability rules

- A normal booking contains one to ten distinct services. The service rows are sequenced in their submitted order and each row receives one eligible staff assignment. Only a walk-in explicitly placed in the waiting queue may contain unassigned service lines.
- For each row, duration and price are snapshotted from the active service and branch override; the current service buffer is also snapshotted. The next service starts after the previous service duration **and** buffer. The parent appointment range includes every service duration and buffer.
- A booking must fall within the branch’s local operating hours. The database validates the branch timezone, active service and branch offering, active staff, branch assignment and service eligibility, staff weekly schedule, breaks, leave/unavailability, and existing reservations.
- Each staff reservation includes its service and following buffer. A PostgreSQL exclusion constraint on active time ranges is the final concurrency guard. Concurrent bookings for overlapping staff time cannot both commit. Rescheduling takes a transactional lock, revalidates all availability, replaces reservations atomically, and leaves the original reservation intact if the new slot conflicts.
- Cancelling and marking no-show release active reservations while retaining appointment and status history. Check-in, service start, service completion, cancellation, no-show, and rescheduling are restricted by current lifecycle state. Services proceed in order; a later service cannot start before earlier services are completed.
- No-show is available after the scheduled start time. Appointments store a branch-local business date alongside timezone-aware start and end timestamps.
- Staff choices shown to reception roles are eligible for the selected service and date. The selector does not claim to display live time-slot availability; schedules, breaks, leave, and conflicts are authoritatively rechecked when a booking or reschedule is submitted.

## Access and privacy

Organization owners/admins and authorized branch managers can manage appointments in their permitted organization/branch scope. Receptionists can manage appointments only in their assigned branch. Stylists/therapists can read only appointments with an assigned service of their own linked staff profile and may progress their assigned service. Inventory managers and customers receive no appointment workspace permission in this phase.

RLS and server-side capability checks both apply. Appointment service rows are limited to the stylist’s assigned service rows; status event history is not exposed to stylists. A narrow database routine returns only the customer name for appointments visible to the caller; it does not return customer contact details. Contact details used by authorized reception staff come from the separately permissioned customer search. No public API routes, third-party messaging, or background jobs were added.

## Lifecycle and audit

Appointment lifecycle states are `booked`, `checked_in`, `in_service`, `completed`, `cancelled`, and `no_show`. Service rows move from `scheduled` to `in_service` to `completed`, in order. Database RPCs perform state changes transactionally and append status events. Sanitized audit records omit free-form contact data. Cancellation reason is retained on the appointment and status event.

## Verification

The database suite verifies 49 appointment assertions: multi-service order and snapshots, branch-local scheduling, service and staff eligibility, branch hours, weekly schedule, break and leave checks, invalid state transitions, cancellation/no-show slot release, overlapping booking rejection, reschedule conflict/recheck, stylist row scope, minimized customer-name access, role boundaries, and tenant/branch isolation. The PostgreSQL exclusion constraint provides the race-safe commit boundary.

The Chromium end-to-end journey verifies booking, check-in, service start and completion, two simultaneous browser submissions for the same staff interval (exactly one booking and one conflict), rejection of a conflicting reschedule, acceptance of a free reschedule, cancellation with reason, and the existing onboarding and two-tenant context-tampering regression scenarios. Status changes that remove their action forms are verified by the revalidated appointment status and reason on the detail page.

## Implementation files

- `src/modules/appointments/`: server actions and queries, validation, presentation components, formatters, and styles.
- `src/app/(app)/appointments/`: calendar workspace, detail route, loading and error states.
- `supabase/migrations/20261205000700_scheduling_appointments.sql`: appointment records, reservations, lifecycle, RLS, and atomic booking/status routines.
- `supabase/migrations/20261205000800_appointment_staff_scope.sql`: stylist row scope and minimized customer-name routine.
- `supabase/migrations/20261205000900_appointment_staff_options.sql`: scoped eligible-staff lookup.
- `supabase/tests/appointments.test.sql`, `tests/unit/appointment-schemas.test.ts`, `tests/unit/permissions.test.ts`, and `tests/e2e/auth-onboarding.spec.ts`.

The schema follows [the approved database design](../architecture/database-schema.md), API boundary [specification](../architecture/api-specification.md), and [security architecture](../architecture/security-architecture.md). No separate service or architecture deviation was introduced.

## Limitations and next dependencies

- Real-time available-slot search and slot suggestions are not implemented; an attempted booking receives an authoritative validation result.
- Revenue remains unavailable on the operational dashboard until finalized sales and verified payment records exist.
- There is no POS, invoice, payment, refund, notification, WhatsApp, or AI behavior in this module.
- E2E verification used a verified local development server on port 3000 with the local Supabase stack. A temporary Playwright config was used to reuse it and was removed after verification.
