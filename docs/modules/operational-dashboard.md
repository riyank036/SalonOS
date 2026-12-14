# Operational Dashboard

## Scope and access

`/dashboard` is a server-rendered read surface for the active branch. It requires the server-resolved `appointment.manage` capability. The role set is organization owner, organization admin, assigned branch manager, and assigned receptionist. The organization and branch IDs come only from verified tenant context; the page does not accept tenant selectors from query parameters or the browser.

The page reads appointments and appointment service rows under the authenticated Supabase client and existing RLS. Customer names come from the existing minimized `get_appointment_customer_names` routine. Current staff availability is an aggregate and is governed by [ADR-0011](../architecture/decisions/ADR-0011-branch-staff-availability-aggregate.md). No metrics, chart values, or schedule entries are hardcoded or presented as real when unavailable.

## Metric definitions

The day is the current calendar date in the active branch's `time_zone`; appointment membership uses the stored branch-local `appointments.business_date`.

| Dashboard metric | Definition |
| --- | --- |
| Appointments today | All appointment records with today's branch business date, including completed, cancelled, and no-show records. |
| Upcoming today | `booked` appointments today whose scheduled start is at or after request time. Checked-in and in-service visits are arrivals/active work, not upcoming bookings. |
| Completed today | Appointments with today's branch business date and status `completed`. |
| Cancellations today | Appointments with today's branch business date and status `cancelled`. No-shows remain a distinct appointment state and are not counted as cancellations. |
| Walk-ins today | Today's appointments with source `walk_in`, excluding `cancelled` and `no_show`. Completed walk-ins remain counted. |
| Staff on shift | Active staff with an active branch assignment, branch currently open, current weekly shift active, not on a scheduled break, and no active leave/unavailability/training exception covering request time. |
| Staff available now | Staff on shift with no active `staff_booking_slots` reservation covering request time. “In an active appointment” is on-shift minus available. |

The agenda shows at most the next eight future booked visits plus checked-in and in-service work for the current branch day. It is sorted by scheduled start. Cancelled, no-show, and completed records are not in the active agenda.

Revenue is omitted until finalized sales and verified payment records are implemented. No revenue, conversion, historical trend, or daily-close values are inferred from appointment prices.

## Failure and empty states

- An empty schedule shows a clear no-more-visits message; metric zeroes are returned from the real scoped queries.
- Loading uses neutral skeletons only.
- Query failures enter the dashboard error boundary with a retry action. Internal query details are not shown to the user.
- Customer or service names missing from readable source rows are identified as unavailable rather than replaced with invented names.

## Verification

- Unit tests cover appointment metric definitions, terminal states, walk-in exclusions, and active agenda ordering.
- Database tests verify active schedules, breaks, leave exceptions, assigned-branch access, unassigned-branch and cross-tenant denial, role boundaries, and anonymous execute denial.
- The Playwright owner/reception flow asserts exact database-backed appointment counts after completing a walk-in.

See [the database schema](../architecture/database-schema.md), [security architecture](../architecture/security-architecture.md), and [ADR-0011](../architecture/decisions/ADR-0011-branch-staff-availability-aggregate.md).
