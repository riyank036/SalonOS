# SalonOS AI project progress

**Updated:** 2026-12-05  
**Foundation verification:** PASS — authentication and multi-tenant onboarding passed the required local browser journey.  
**Operational module status:** Modules 1–6 are PASS; module evidence follows.

## Delivered foundation

- Next.js App Router and typed server-side application foundation.
- Supabase Auth session handling and protected routes.
- Organization membership and branch context with server-side role checks.
- PostgreSQL tenant relationships, RLS policies, grants, and resumable owner onboarding operations.
- Persisted onboarding for organization, first branch, weekly hours, and service categories.
- Unit, API, database isolation, and Playwright test layers.

At the time of this foundation verification, operational modules had not begun. The current module status is recorded below; billing, payments, inventory, messaging, and AI remain deferred.

## E2E environment

- Windows host; Node.js `v26.13.0`; Next.js `16.4.6`; `@playwright/test` `1.65.2`; Supabase CLI `3.5.0`.
- Playwright Chromium and headless shell were present in `npx playwright install --list`. Installed Chromium was `159.0.8154.6`; a direct headless browser request to local Supabase Auth returned HTTP 200.
- E2E ran in Chromium only with one worker. The existing Playwright `webServer` launched the project's Next.js development server at `127.0.0.1:3100`.
- Local Supabase Auth, Postgres, Kong, and REST were healthy. Mailpit was enabled only during confirmation-link verification, then the original Auth confirmation setting and redirect allowlist were restored. Local Supabase data volumes were preserved.

The repository's local `.env.local` resolved the required public Supabase URL as empty during one run. For E2E, the local URL and publishable key were supplied to the test process from `npx supabase status -o json`; values were not written to source or printed. The confirmation flow used `APP_BASE_URL=http://127.0.0.1:3100` and local Mailpit only. No real email was sent.

To repeat the valid callback case, temporarily set `auth.email.enable_confirmations = true` and allow `http://127.0.0.1:3100/auth/callback` in `auth.additional_redirect_urls`, then start the local Mailpit service. Restore those two configuration values and restart the local stack after the run. The committed/local configuration was restored after this verification.

## Browser scenarios and results

Command:

```powershell
$local = (& npx supabase status -o json | ConvertFrom-Json)
$env:NEXT_PUBLIC_SUPABASE_URL = [string]$local.API_URL
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = [string]$local.PUBLISHABLE_KEY
$env:APP_BASE_URL = 'http://127.0.0.1:3100'
$env:E2E_EMAIL_CONFIRMATION = 'true'
$env:E2E_MAILPIT_URL = [string]$local.MAILPIT_URL
npm run test:e2e -- --workers=1 --project=chromium
```

Result: **1 Playwright test passed** (45.6 seconds for the scenario; 55.8 seconds total).

The scenario verified:

- Unauthenticated context API returns 401; protected dashboard sends the user to sign-in.
- Invalid confirmation code and an untrusted `next` URL return safely to sign-in.
- Owner registration, local email confirmation, successful callback, and session cookie persistence.
- Organization creation; first branch, working hours, and service categories; onboarding progress after refresh; sign-out/sign-in resume; completion to the dashboard.
- Sign-in, sign-out, protected-route rejection, and session persistence after reload.
- A second independent owner and organization, with forged first-tenant organization and branch IDs in cookies, query parameters, and context-switch actions. Server-resolved context remained limited to the authenticated tenant; unauthorized switches were rejected.
- The onboarding Back action submits successfully and restores saved working hours; no invalid React `formAction` warning was observed.

## E2E failure diagnosis and corrections

| Reported issue | Evidence and cause | Result |
| --- | --- | --- |
| `VirtualAlloc failed` | Earlier Chromium startup attempts coincided with low free memory and high process count. Chromium was installed and launched directly; the single-worker browser journey later passed without changing permanent worker settings. This is consistent with host resource pressure, not a browser-version incompatibility. | No dependency downgrade or permanent resource workaround. |
| `spawn UNKNOWN` | Earlier worker startup failed on the same constrained host while a restrictive Node heap setting was in use. Normal Node settings and the existing one-worker Chromium project subsequently launched and passed. The host did not expose a more specific Win32 spawn error. | Treated as a host/process-resource failure; no Playwright replacement. |
| Chromium / worker startup | Playwright and Chromium installations were verified, direct browser access worked, and the configured E2E run launched successfully. | Verified. |
| Local server approval rejection | The prior production-mode `npm run start` launch was rejected by the execution policy. It was not retried or bypassed. The standard Playwright command used its existing development `webServer` configuration, which ran successfully. | No production server was launched. |
| Empty Supabase URL during an early E2E attempt | Next.js reported `Invalid URL` with an empty `NEXT_PUBLIC_SUPABASE_URL`; local Supabase CLI values were then supplied to the test process. | Test environment corrected without changing app configuration. |
| Confirmation callback lost session | Browser trace showed successful code exchange and session `Set-Cookie`, but the callback redirect host changed from `127.0.0.1` to `localhost`. The browser's host-scoped cookie was therefore absent on the next request. | `src/app/auth/callback/route.ts` now builds success and error redirects from the same validated `APP_BASE_URL` used by registration. The real confirmation callback and subsequent protected onboarding passed. |
| Onboarding Back action did not post | The Back control was nested with the step data form and did not dispatch its server action correctly. | The step navigation now submits through a separate form; E2E asserts the POST succeeds and saved hours return. |
| Incomplete onboarding had no sign-out control | The required sign-out/resume journey was not reachable from the onboarding layout. | A sign-out control was added to onboarding and E2E verified that sign-in resumes the saved step. |

The onboarding entry route also loads incomplete owner onboarding before redirecting active members to the dashboard; browser verification confirms the owner resumes at the saved step.

## Automated checks

| Check | Result |
| --- | --- |
| `npm run test:e2e -- --workers=1 --project=chromium` with the local confirmation setup above | Pass — 1 browser scenario |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm run test:unit` | Pass — 6 tests |
| `npm run test:api` | Pass — 3 tests |
| `npm run test:db` | Pass — 22 pgTAP assertions, including separate tenant identities |
| `npx supabase config validate` | Pass — after restoring the original local Auth settings |
| `npm run build` | Pass — Next.js 16.4.6 production build |

## Remaining limitations

- Confirmation was verified through local Supabase Auth and Mailpit only. External email provider delivery and production domain configuration were not tested.
- E2E-created users and organizations are test-only records in the local Supabase database; no production service or data was used.
- The local Supabase stack was returned to its prior core-service footprint. Optional services, including Mailpit, remain stopped as before this verification.

The authentication and multi-tenant onboarding foundation is browser-verified. This historical foundation section predates the operational module work recorded below.

## Operational module gates

### Module 1 — Services: PASS — Module verified

**Date:** 2026-12-05  
**Environment:** Local Windows development stack, local Supabase/PostgreSQL, Chromium only. No production services or data were used.

Implemented categories and organization-wide service create/edit, decimal-safe base prices, duration and buffer validation, branch enablement and price/duration overrides, provider base records, branch assignments, service eligibility, audit records, and server-side RBAC/RLS. A static /services route now replaces the design-preview route. Full employee contact, schedule, breaks, holidays, and leave management remain part of Module 2.

**Migrations applied locally:**

- 20261205000100_catalog_services.sql
- 20261205000200_allow_inactive_service_eligibility.sql

The second migration fixes an integrity issue found by the DB suite: deactivating eligibility when a branch service is disabled must be allowed even though active eligibility requires the service to be enabled.

**Files and areas added or changed:**

- src/modules/catalog/: server queries/actions, Zod schemas, service catalog workspace and responsive styles.
- src/modules/staff/: minimal provider profile/branch assignment setup needed for service eligibility; the Staff module is not complete.
- src/modules/identity-access/domain/permissions.ts and src/modules/identity-access/infrastructure/database.types.ts: service capabilities and schema types.
- src/app/(app)/services/page.tsx: tenant-protected live catalogue route.
- supabase/migrations/: tables, composite tenant keys, constraints, RLS, grants, role capabilities, RPCs, audit trigger, and eligibility correction.
- supabase/tests/catalog_services.test.sql, tests/unit/service-schemas.test.ts, tests/unit/permissions.test.ts, and tests/e2e/auth-onboarding.spec.ts.
- docs/modules/services.md and docs/architecture/decisions/ADR-0007-catalog-change-audit.md.

**Verification performed:**

| Check | Result |
| --- | --- |
| npm run test:unit | Pass — 17 tests |
| npm run test:api | Pass — 3 tests |
| npm run test:db | Pass — 47 pgTAP assertions, including two-organization isolation and branch scope |
| npm run test:e2e -- --workers=1 --project=chromium | Pass — 1 browser journey covering existing auth/onboarding/isolation plus category, service create/edit, price/duration override, provider assignment, and branch disable |
| npm run typecheck | Pass |
| npm run lint | Pass |
| npm run build | Pass — Next.js 16.4.6 |
| npx supabase db lint --schema public --fail-on error | Pass — no errors; one pre-existing warning in save_onboarding_categories about setup_row |

The browser exposed that numeric JSON values were decoded by JavaScript as numbers. Catalogue reads now cast PostgreSQL numeric prices to text at the PostgREST boundary, preserving decimal strings. A test locator was also corrected to select the new category through the service form rather than treating its hidden option as visible.

**Known limitations:** provider eligibility is not based on working schedules yet. Date/time availability depends on later staff scheduling and appointment rules. No appointments, CRM, billing, inventory, messaging, or AI were implemented.

### Module 2 — Staff: PASS — Module verified

**Date:** 2026-12-05  
**Environment:** Local Windows development stack, local Supabase/PostgreSQL, Chromium only. No production services or data were used.

Extended the existing `staff_profiles` and `staff_branch_assignments`; no duplicate staff identity or assignment tables were added. Implemented employee profile/contact editing, date-effective branch assignments, weekly hours and breaks, weekly days off, dated leave/unavailability/training, cancellation, and inactive staff handling. Organization/branch context is server-derived, with role checks and RLS on all Staff records. Inactive staff automatically lose service eligibility.

**Migrations applied locally:**

- 20261205000300_staff_operations.sql — profile fields, schedule and exception tables, grants, RLS, validation, audit triggers, and server RPCs.
- 20261205000400_staff_self_scope_and_all_day.sql — linked assignment read and explicit all-day exception metadata.
- 20261205000500_staff_self_rls_helper.sql — boolean-only SECURITY DEFINER helper to remove recursive staff profile/assignment RLS evaluation.

**Files and areas added or changed:**

- `src/modules/staff/`: input schemas, server actions/queries, workspace, and responsive styles.
- `src/app/(app)/staff/page.tsx`: protected Staff workspace route.
- `src/modules/identity-access/domain/permissions.ts` and database types: Staff capabilities and table/RPC types.
- `supabase/migrations/20261205000300_staff_operations.sql` through `20261205000500_staff_self_rls_helper.sql` and `supabase/tests/staff_operations.test.sql`.
- `tests/unit/staff-schemas.test.ts`, `tests/unit/permissions.test.ts`, and `tests/e2e/auth-onboarding.spec.ts`.
- `docs/modules/staff.md` and [ADR-0008](architecture/decisions/ADR-0008-staff-schedule-records.md), [ADR-0009](architecture/decisions/ADR-0009-staff-self-scope-rls.md).

**Verification performed:**

| Check | Result |
| --- | --- |
| `npm run test:unit` | Pass — 21 tests |
| `npm run test:api` | Pass — 3 tests |
| `npm run test:db` | Pass — 80 pgTAP assertions across service, Staff, and tenant-isolation suites; Staff suite has 33 assertions |
| `npm run test:e2e -- --workers=1 --project=chromium` | Pass — 1 browser journey (about 1.4 minutes), including staff profile, branch assignment, schedule/breaks, all-day leave/cancel, auth, onboarding, Services, and two-tenant context tampering |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm run build` | Pass — Next.js 16.4.6 |
| `npx supabase db lint --schema public --fail-on error` | Pass — no errors; one existing warning in `save_onboarding_categories` about `setup_row` |

The first reruns exposed only verification setup issues: the E2E process initially targeted the `.env.local` callback origin and expected email confirmation while local Auth was configured for immediate sessions; after aligning `APP_BASE_URL` and `E2E_EMAIL_CONFIRMATION` with the local test origin and Auth setting, the browser journey passed. A Staff locator initially selected Tuesday's break control while checking Monday; the corrected Monday locator passed. No application correction was needed from these browser runs. The recursive RLS failure found by the database suite was corrected with migration 005 and the full database suite then passed.

**Known limitations:** staff account invitations and self-service leave approval are not implemented. Staff-to-service eligibility remains in Services. Weekly schedules and exceptions are not consumed by appointment availability yet. No Customers, Appointments, Walk-ins, POS, billing, inventory, messaging, or AI workflows have been implemented.

### Module 3 — Customer CRM: PASS — Module verified

**Date:** 2026-12-05  
**Environment:** Local Windows development stack, local Supabase/PostgreSQL, Chromium only. No production services or customer data were used.

Implemented branch-scoped customer search and registration, profile contact preferences, optional preferred staff, typed notes, and append-only consent history. Customer identity is organization-wide with normalized phone/email uniqueness; a branch profile gates each branch's access. Duplicate detection is advisory, while database unique indexes prevent duplicates including concurrent submissions. Narrow server routines enforce membership, capability, customer linkage, and branch scope. RLS, server authorization, input validation, and sanitized audit logging work together. No messages are sent.

**Migration applied locally:** `20261205000600_customer_crm.sql` (verified in local migration list). It adds `customers`, `customer_branch_profiles`, `customer_notes`, and `customer_consents`, together with constraints, indexes, role grants, RLS, validation/audit triggers, and scoped RPCs. No appointment or sales tables were introduced.

**Files and areas added or changed:**

- `src/modules/customers/`: validation schemas, server actions/queries, workspace, detail view, and responsive styles.
- `src/app/(app)/customers/page.tsx` and `src/app/(app)/customers/[customerId]/page.tsx`.
- `src/modules/identity-access/domain/permissions.ts` and database types: CRM capabilities and tables/RPCs.
- `supabase/migrations/20261205000600_customer_crm.sql` and `supabase/tests/customer_crm.test.sql`.
- `tests/unit/customer-schemas.test.ts`, `tests/unit/permissions.test.ts`, and `tests/e2e/auth-onboarding.spec.ts`.
- `docs/modules/customers.md` and [ADR-0010](architecture/decisions/ADR-0010-customer-identity-and-branch-access.md).

**Verification performed:**

| Check | Result |
| --- | --- |
| `npm run test:unit` | Pass — 24 tests across 5 files |
| `npm run test:api` | Pass — 3 tests |
| `npm run test:db` | Pass — 119 pgTAP assertions across Services, Staff, Customer, and tenant isolation; Customer suite included |
| `npm run test:e2e -- --config=playwright.verify.temp.config.ts --workers=1 --project=chromium` | Pass — one Chromium journey covering auth/onboarding, two-tenant isolation, Services, Staff, customer creation/duplicate prevention, profile update, note, consent, and unavailable-history states. Reused the verified same-project development server on `localhost:3000`; the temporary config was removed after the run. |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm run build` | Pass — Next.js 16.4.6 |
| `npx supabase db lint --schema public --fail-on error` | Pass — no errors; one existing onboarding warning in `save_onboarding_categories` about `setup_row` |
| `npx supabase migration list` | Pass — local migration `20261205000600` is applied |

The first browser run exposed an ambiguous test locator that matched both the note type selector and note textbox. The locator now targets the textbox by role/name, and the full Chromium journey passed. The standard E2E config could not start a second dev server because an existing same-project Next process held the `.next` development lock on port 3000 while the checked-in config targets 3100. Its repository path, process, and sign-in response were verified; the suite then reused that server with a temporary, removed-after-use config. This was a test-environment issue; no application defect was found in the customer workflow.

**Known limitations at CRM acceptance:** appointment/service history, last/upcoming visits, visit frequency, and spending were not available. Appointments have since been implemented, but the CRM history query and presentation remain outstanding; spending is still unavailable until verified financial records exist. Follow-up tasks and actual outbound notifications remain future scope. Customer identities and contact preferences are currently visible only through an authorized branch link; organization-wide linking is an admin/owner action.

### Module 4 — Appointments: PASS — Module verified

**Date:** 2026-12-05  
**Environment:** Windows local development stack, local Supabase/PostgreSQL, Chromium only. No production services or data were used.

Implemented the branch-local appointment calendar and detail route, sequential multi-service booking, staff assignment, rescheduling, cancellation, no-show, check-in, and service progression. Availability checks run on the server and again in PostgreSQL against branch hours/timezone, service availability, staff assignment/eligibility, weekly hours, breaks, leave, and existing reservations. Service duration, buffer, and price are snapshotted. A PostgreSQL exclusion constraint protects staff time ranges from simultaneous conflicting bookings; critical booking and lifecycle changes run atomically.

**Migrations applied locally and verified:**

- `20261205000700_scheduling_appointments.sql` — appointment and service rows, staff reservation ranges, status events, RLS, lifecycle routines, and transactional availability checks.
- `20261205000800_appointment_staff_scope.sql` — stylist service-row scope and limited appointment customer-name access.
- `20261205000900_appointment_staff_options.sql` — branch/service/date-scoped staff choices for appointment booking.

**Files and areas added or changed:**

- `src/modules/appointments/`: validation, actions, queries, workspace/detail UI, formatters, and responsive styles.
- `src/app/(app)/appointments/page.tsx`, detail route, loading state, and error state.
- `src/modules/identity-access/domain/permissions.ts`, database types, and `tests/unit/permissions.test.ts` for appointment role capabilities.
- `supabase/migrations/20261205000700_scheduling_appointments.sql` through `20261205000900_appointment_staff_options.sql` and `supabase/tests/appointments.test.sql`.
- `tests/unit/appointment-schemas.test.ts` and the expanded `tests/e2e/auth-onboarding.spec.ts`.
- `docs/modules/appointments.md`.

**Verification performed:**

| Check | Result |
| --- | --- |
| `npm run test:unit` | Pass — 27 tests across 6 files |
| `npm run test:api` | Pass — 3 tests |
| `npm run test:db` | Pass — 168 pgTAP assertions across 5 suites; 49 appointment assertions |
| `npm run test:e2e -- --config=playwright.verify.temp.config.ts --workers=1 --project=chromium` | Pass — one Chromium journey covering booking, check-in, service start/completion, two simultaneous same-slot bookings with exactly one winner, conflicting and valid reschedules, cancellation, authentication/onboarding, and two-tenant context tampering. It reused the verified project server on `localhost:3000`; the temporary config was removed after the run. |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm run build` | Pass — Next.js 16.4.6 production build; `/appointments` and `/appointments/[appointmentId]` compiled as dynamic routes |
| `npx supabase db lint --schema public --fail-on error` | Pass — exit code 0; non-blocking warnings remain for `setup_row` in onboarding and unused `line_number`/`actor_profile` variables in `create_appointment` |
| `npx supabase migration list` | Pass — migrations through `20261205000900` are applied to the local database |

The first browser request returned HTTP 500 because client components imported time-formatting helpers from the server-only appointment query module, pulling `next/headers` and the Supabase server client into the client bundle. The helpers were moved to `src/modules/appointments/presentation/appointment-formatters.ts`; the local context endpoint then returned its expected unauthenticated 401 and the production build passed. The first lifecycle assertions expected transient form messages; browser evidence showed the actions had persisted and the forms were removed after revalidation, so assertions now verify the resulting persisted status and cancellation reason. The simultaneous-booking assertion now waits for both action states before checking the exactly-one-winner result. One customer-note save took 6.57 seconds in the local trace; its assertion timeout is 15 seconds, and the subsequent full Chromium journey passed. No SQL policy or permission was weakened.

**Known limitations:** the booking UI lists eligible staff but does not display live available time slots; the server and database remain authoritative on submit. Appointment history is available to managers/reception, while stylists see only assigned service rows. The Walk-ins module reuses this lifecycle. Operational dashboard metrics are implemented in Module 6; revenue remains unavailable until verified sales and payment records exist. POS, billing, payments, refunds, inventory, messaging, WhatsApp, and AI are deferred.

### Next gate

Module 4 — Appointments, Module 5 — Walk-ins, and Module 6 — Operational Dashboard passed their acceptance gates. Module 5 and 6 results follow. POS, billing, payments, inventory, messaging, WhatsApp, and AI remain out of scope for this implementation phase.

### Module 5 — Walk-ins: PASS — Module verified

**Date:** 2026-12-05  
**Environment:** Windows local development stack, local Supabase/PostgreSQL, Playwright 1.65.2 with Chromium only. No production services or customer data were used.

Implemented the receptionist walk-in flow with either immediate eligible-staff assignment or an explicit unassigned waiting queue. Walk-ins reuse appointment and service rows, start checked in, snapshot current service terms, and can be assigned later with an atomic availability recheck and staff-time reservation. Queue state follows service progression and retains completion/cancellation/no-show history. Request keys prevent duplicate queue entries.

**Migrations applied locally and verified:**

- `20261205001000_walk_in_queue.sql` — queue records, RLS, queue read scope, idempotent create and assignment routines, and nullable assignment support for waiting service lines.
- `20261205001100_appointment_service_assignment_guard.sql` — blocks service start while any service line is unassigned.

**Files and areas added or changed:**

- `src/modules/walk-ins/`: scoped queries, validated server actions, receptionist workspace, and responsive styles.
- `src/app/(app)/walk-ins/`: route, loading, and error states; Walk-ins navigation entry.
- Appointment types, queries, detail actions, and validation updated to represent explicitly unassigned queue lines.
- `supabase/migrations/20261205001000_walk_in_queue.sql`, `20261205001100_appointment_service_assignment_guard.sql`, and walk-in cases in `supabase/tests/appointments.test.sql`.
- `tests/unit/appointment-schemas.test.ts` and `tests/e2e/auth-onboarding.spec.ts`.
- `docs/modules/walk-ins.md` and updates to `docs/modules/appointments.md`.
- `.env.example` now contains empty variable placeholders only; the prior non-placeholder values were removed.

**Verification performed:**

| Check | Result |
| --- | --- |
| `npm run test:unit` | Pass — 30 tests across 6 files |
| `npm run test:api` | Pass — 3 tests |
| `npm run test:db` | Pass — 199 pgTAP assertions across 5 suites; 80 assertions in the appointment/walk-in suite |
| `npx playwright test --config=<temporary config outside repository> --workers=1 --project=chromium` | Pass — one Chromium journey (1.9 minutes) covering authentication/onboarding, customer/service/staff setup, appointment booking and race conflict, unassigned walk-in queueing, later team assignment and service completion, and two-tenant context tampering. The same-project `localhost:3000` dev server was reused. |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm run build` | Pass — Next.js 16.4.6; `/walk-ins` compiled as a dynamic route |
| `npx supabase db lint --schema public --fail-on error` | Pass — no errors; three existing unused-variable warnings in onboarding/appointment routines |
| `npx supabase migration list` | Pass — local migrations through `20261205001100` are applied |

Browser evidence initially showed a stale onboarding test expectation (server-action redirect is HTTP 303), so the test now asserts saved user-visible state. The temporary Playwright config was moved outside the watched app root and the local dev server was run using the same `localhost` origin as `APP_BASE_URL`. The walk-in assignment succeeds and queue status/assigned staff are verified after server revalidation rather than by expecting a success message inside the removed assignment form. No RLS policies or permission checks were weakened.

**Known limitations:** there is no live waiting-time estimate, queue prioritization UI, or live availability slot picker. When a customer or service is missing, the receptionist navigates to the existing Customer or Services module. Finance, POS, inventory, messaging, and AI remain deferred.

### Next gate

Module 5 — Walk-ins passed its acceptance gate before Module 6 began. Module 6 passed; its results are recorded below.

### Module 6 — Operational Dashboard: PASS — Module verified

**Date:** 2026-12-05  
**Environment:** Windows local development stack, local Supabase/PostgreSQL, Next.js 16.4.6, Chromium 159.0.8154.6 with Playwright 1.65.2. No production services or customer data were used.

Replaced the design-preview dashboard with branch-scoped records and metric definitions. The page derives the business date from the active branch timezone, queries appointment and service rows through the authenticated Supabase client and existing RLS, and uses the existing minimized customer-name routine. A new restricted aggregate returns only current on-shift and available staff counts. Revenue and unsupported trend metrics are omitted.

**Metric rules:** appointments today includes every stored appointment status for the branch business date; upcoming today means booked visits at or after request time; completed and cancelled counts use their explicit appointment status; walk-ins exclude cancelled/no-show visits; staff availability respects branch opening hours, active assignments, working hours, breaks, active exceptions, and current staff reservations. The agenda contains up to eight future booked, checked-in, or in-service visits.

**Migration applied locally:**

- `20261205001200_operational_dashboard.sql` — private actor-checked availability aggregate and authenticated invoker-rights RPC wrapper; no table or appointment RLS changes.

**Files added or changed:**

- `src/modules/reporting/domain/dashboard-metrics.ts` and `application/dashboard.queries.ts`.
- `src/modules/reporting/presentation/dashboard.module.css`.
- `src/app/(app)/dashboard/page.tsx`, `loading.tsx`, and `error.tsx`.
- `src/modules/identity-access/infrastructure/database.types.ts`.
- `supabase/migrations/20261205001200_operational_dashboard.sql` and availability cases in `supabase/tests/appointments.test.sql`.
- `tests/unit/dashboard-metrics.test.ts` and dashboard metric assertions in `tests/e2e/auth-onboarding.spec.ts`.
- `docs/modules/operational-dashboard.md`, ADR-0011, and updates to database schema, system architecture, API specification, security architecture, Appointments, Walk-ins, and this progress log.

**Verification performed:**

| Check | Result |
| --- | --- |
| `npm run test:unit` | Pass — 32 tests across 7 files |
| `npm run test:api` | Pass — 3 tests |
| `npm run test:db` | Pass — 208 pgTAP assertions across 5 suites; 89 in the appointment/walk-in/dashboard suite |
| `npm run test:e2e -- --workers=1 --project=chromium` | Pass — one full Chromium journey (1.4 minutes), including exact today/upcoming/completed/cancellation/walk-in counts after completing a walk-in, plus existing onboarding, booking concurrency, and tenant-isolation checks. Local email confirmation was disabled, matching restored Supabase Auth configuration; no Auth settings were changed. |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm run build` | Pass — Next.js 16.4.6; `/dashboard` compiled as a dynamic server-rendered route |
| `npx supabase db lint --schema public --fail-on error` | Pass — no errors and no warnings in the new function; three pre-existing unused-variable warnings remain in onboarding/appointment routines |
| `npx supabase migration list` | Pass — local migrations through `20261205001200` are applied |
| `git diff --check` | Pass |

The first dashboard-era browser attempt used `E2E_EMAIL_CONFIRMATION=true` even though local Auth has `enable_confirmations=false`; it stopped after registration had correctly entered onboarding. Later attempts exposed E2E-only assumptions: the walk-in fixture closed at 20:00 for a 60-minute service plus buffer while the browser was running at 19:11 India time, the staff action exceeded a five-second assertion timeout, and the first “Add break” selector targeted Sunday after the fixture opened Sunday. The fixture now has a sufficient daily window, the action assertion allows 15 seconds, and the break control is scoped to Monday. The full Chromium journey then passed. No application authorization or RLS was weakened.

**Known limitations:** metrics refresh on page load; real-time subscriptions and historical trends are not implemented. Revenue is omitted until finalized sales and verified payment records exist. This phase adds no sales, POS, payment, inventory, messaging, or AI behavior.

### Operational implementation gate — 2026-12-05

Modules 1–6 requested for the operational phase have passed their recorded acceptance checks. Sales, checkout, invoices, payments, refunds, inventory, WhatsApp, and AI were deferred from that phase. Financial implementation planning is recorded below; no financial code or migration has started.

## Financial foundation contract — accepted baseline; implementation not started

**Status at acceptance:** ADR-0012 records the accepted MVP baseline. The later read-only technical verification below found contract gaps that must be clarified before the affected implementation stages. No application code, database schema, migration, RLS policy, permission source, or business workflow was changed for this phase.

See [Financial foundation implementation plan](implementation-plans/financial-foundation.md) and [ADR-0012](architecture/decisions/ADR-0012-financial-transaction-contracts.md) for verified data paths, relationships, transaction/idempotency boundaries, security contract, staged implementation gates, tests, and remaining blockers.

**Database migrations:** none created or modified. Financial tables/RPCs remain specifications only; the latest operational migration already applied locally is `20261205001200_operational_dashboard.sql`.

**Documentation updated:** `README.md`; PRD, user roles, user flows, and implementation backlog; database, API, security and system architecture; architecture index; new ADR-0012; financial implementation plan; this progress file; and the CRM module note.

**Verification:** relative Markdown links passed across 14 updated documents, and nine cross-document contract markers passed. The trailing-space scan found only eight existing intentional Markdown hard breaks in progress-log date metadata; no newly authored financial text has trailing whitespace. `git diff --check` was run, but its result is not treated as a content check because this workspace reports the repository files as untracked. No database reset, production access, application test suite, or migration command was run; application tests are not applicable because no source or database implementation changed.

**Implementation gates:** proposed ADR-0013 cancellation basis and post-lock event-time/date-lock behavior require review before financial migrations. Payment correction remains disabled until replacement amount and reverse-only void semantics are approved. Refund decisions need an owner decision on full versus partial approval; payouts need an owner decision on whether the payout actor may be the requester or approver. No requester may approve their own refund, including in a one-person organization. Zero-adjusted-charge cancellation and re-cancellation behavior remains unresolved. Discount values have no global defaults; discounts fail closed per organization/role and remain unavailable until reason validation is approved. Professional review blocks printable/tax-compliance claims, not internal records. No GST calculation, gateway, inventory, or non-appointment sale is authorized by this contract.

## Financial technical implementation verification — 2026-12-05

**Status:** Documentation-only technical blueprint completed; financial implementation has not started. Accepted ADR-0005 and ADR-0012 remain unmodified. Proposed ADR-0013 documents required review rather than silently changing either accepted decision.

**Local database evidence (read-only):** 26 public tables; all 26 have RLS enabled. Migration ledger latest is `20261205001200`. No financial tables or matching financial routines exist. `organizations.default_currency` and `services.currency` exist; services are FK-bound to organization currency. `appointment_services` has independent status, `line_order` unique per appointment, `numeric(19,4)` price snapshot and currency; source unique key is `(organization_id,branch_id,appointment_id,id)`. Branch has required text `time_zone`, validated by onboarding RPC against `pg_timezone_names`; the table has no zone CHECK. There is no branch currency. Authenticated appointment tables are SELECT-only; lifecycle changes use actor-checked RPCs. Existing roles use the DB `role_capabilities` table and TS capability map. `audit_logs` is reused, has current Owner/Admin SELECT RLS and no authenticated DML, but no mutation guard against privileged service-role/admin operations.

**Technical findings:** completion is per appointment-service row; the current completion RPC marks the parent complete only after all service rows are completed. The future financial FK must include `appointment_id` to reference the existing source unique key and prove the line belongs to its sale's appointment. Full cancellation must credit the whole adjusted charge rather than only current due; accepted ADR-0012 wording is ambiguous here. PostgreSQL transaction-start time can misdate a lock-waiting transaction across midnight, so proposed ADR-0013 recommends post-lock `clock_timestamp()` with sorted/rechecked date locks. Current payment-correction API lacks a replacement amount. The refund capacity formula was clarified so payout can consume its own approved reservation while still excluding competing requests' reservations; this prevents a fully reserved request from becoming unpayable. Existing `audit_logs` has no UPDATE/DELETE/TRUNCATE guard despite ADR-0005's append-only rule; no current application or migration writes were found that mutate it. Add a reviewed guard before financial writes and test it against a privileged runtime role.

**Documentation added/updated:** [financial implementation blueprint](implementation-plans/financial-implementation-blueprint.md), proposed [ADR-0013](architecture/decisions/ADR-0013-financial-cancellation-and-event-time.md), financial foundation plan, database schema, API/security architecture, system architecture, PRD, user roles, implementation backlog, architecture index, and this progress log.

**Commands/checks:** read-only local inspection used `npx supabase status`, `docker ps --format '{{.Names}}'`, `docker exec supabase_db_salonos-ai psql ... -c "<catalog SELECT queries>"`, and targeted `rg`/`Get-Content` reads. Catalog queries confirmed table/RLS counts, applied migration ledger, columns, types, keys, indexes, policies, grants, routine metadata, and financial-object absence. No unit/API/database/Playwright tests were run because no implementation changed. No migration command, reset, database write, production access, application source change, or permission/RLS change was performed.

**Remaining blockers:** accept/reject ADR-0013 before financial migrations; confirm replacement amount/void semantics before payment correction; decide refund approval amount and payout actor overlap before refund decision/payout; resolve zero-charge cancellation lifecycle before those cases are enabled; approve discount reason rules before discounts. Discount caps remain organization-configurable with no production defaults. Legal/tax review is required only before printable or compliance claims.
