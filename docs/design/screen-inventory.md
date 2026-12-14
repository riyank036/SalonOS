# Frontend Screen Inventory

Status: design-preview foundation. Routes below render original static preview content only; they are not connected to authentication, APIs, database records or integrations.

| Route | Layout / purpose | Preview-only content |
| --- | --- | --- |
| `/auth/sign-in` | Authentication layout | Inputs/buttons do not authenticate. |
| `/onboarding` | Branch setup layout | Choice cards and continue action do not persist setup. |
| `/dashboard` | Owner/front-desk overview | Metrics, schedule and prompts are sample content. |
| `/appointments` | Staff-lane calendar | Appointment cards, walk-in action and filters are non-functional. |
| `/customers` | Customer list layout | Customer names/history are fictional. |
| `/services` | Service catalogue layout | Prices/durations are illustrative. |
| `/staff` | Team and eligibility layout | Schedules/assignments are illustrative. |
| `/pos` | Checkout/invoice list layout | Does not create invoices, tax records or payments. |
| `/inventory` | Deferred inventory screen | No stock state is represented as actual. |
| `/memberships` | Deferred membership screen | No balance/redemption behavior exists. |
| `/reports` | Owner reporting layout | No business metrics or report calculations exist. |
| `/settings` | Organization settings layout | No configuration/access control actions exist. |

## Navigation

Primary desktop navigation: Overview, Appointments, Customers, Services, Staff, Point of sale, Inventory, Memberships, Reports and Settings. Mobile navigation exposes Overview, Appointments, Customers, Services and Staff; remaining screens remain accessible from the drawer.

## Responsive checks performed

- CSS breakpoints at 1080px and 760px collapse metric/card grids and switch navigation to drawer/bottom tabs.
- Table/calendar containers retain horizontal scrolling rather than compressing operational data into unreadable columns.
- Authentication layout becomes single-column on small screens.
- Buttons become full-width in narrow page-header actions.

## Outstanding design work

- Real auth/session states and permission-aware navigation.
- Real branch/account actions, complete dialog focus management, accessible production dropdowns and command search.
- Form validation/error/success flows wired to server contracts.
- Design review with target salon owners, receptionists and stylists.
- Usability testing for tablet counter use and mobile staff workflows.
- Final visual accessibility audit, contrast measurement and assistive-technology testing after real components/states exist.

## Audit update — 3 December 2026

- Confirmed the design foundation covers the planned shell, authentication/onboarding layouts, dashboard, appointments and representative module routes.
- Added labelled form and table primitives, reusable dialog and success-state patterns, plus keyboard-dismissible branch/account preview menus.
- All added controls remain presentation-only; no authentication, tenant selection, persistence or business workflow is implied.
