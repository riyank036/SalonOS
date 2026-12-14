# SalonOS AI Design System

Status: frontend foundation. All interface copy is English. This document describes original design decisions; it does not claim production accessibility conformance or working business behavior.

## Brand direction

SalonOS AI uses a restrained **orchid violet** as its action color, deep plum navigation for operational focus, and soft ivory/grey surfaces. The visual language is composed, warm and precise: designed for a busy front desk without imitating any competitor identity.

## Tokens

| Category | Tokens | Intended use |
| --- | --- | --- |
| Core | `--ink`, `--muted`, `--surface`, `--canvas`, `--line` | Text, surfaces and structural contrast. |
| Brand | `--violet`, `--violet-dark`, `--violet-soft` | Primary action, focus context and selected navigation. |
| Semantic | `--green`, `--amber`, `--rose`, `--blue` plus soft variants | Status only; never color as the sole meaning. |
| Spacing | `--space-1` through `--space-10` | Four-pixel rhythm for padding, gaps and layouts. |
| Shape | `--radius-sm`, `--radius-md`, `--radius-lg` | Controls, groups and cards. |
| Elevation | `--shadow` | Reserved for emphasis, not default page structure. |

Tokens live in [globals.css](../../src/app/globals.css). They use CSS custom properties so later theming does not require component rewrites.

## Typography and layout

- System sans-serif is used for dense operational UI; a Georgia-based display face is reserved for page titles and brand emphasis, avoiding a remote font dependency.
- Desktop app shell: persistent 260px sidebar, 72px top bar, responsive content max width 1480px.
- Tablet: layout grids collapse before navigation changes.
- Mobile: sidebar becomes a modal drawer and the five most frequent surfaces appear in a labelled bottom tab bar.

## Reusable components

| Component | States/variants | Current use |
| --- | --- | --- |
| `Button` | primary, secondary, ghost, danger | Page actions, forms, state recovery. |
| `Icon` | Original line SVG icon set | Navigation, actions and status context. |
| `Badge` | neutral, green, amber, violet, rose, blue | Appointment/payment/status labels. |
| `Card` | composable surface | Metrics, tables, dashboard modules. |
| `FormField` | label, optional hint | Authentication and future validated forms. |
| `DataTable` | labelled, horizontally scrollable table wrapper | Module list previews. |
| `Dialog` | preview trigger, dismiss/cancel/action | Reusable, non-mutating confirmation pattern. |
| `MetricCard` | semantic icon tone | Preview dashboard/module summaries. |
| `PreviewNotice` | design-preview disclosure | Every app screen with sample operational data. |
| `EmptyState`, `ErrorState`, `SuccessState`, `LoadingRows` | empty, retryable error, success, loading | Foundation states ready for later data connection. |
| `AppShell`, `PageHeader`, `BrandMark` | desktop/mobile shell | Shared navigation/context. |

## Interaction/accessibility foundations

- Native buttons, links, labels and inputs are used for interactive controls.
- Sidebar controls have accessible names; active navigation is visually distinct.
- Branch and account preview menus use native buttons, `aria-expanded`, menu semantics and Escape dismissal. They deliberately do not switch tenant context or expose account actions.
- Dialog previews support mouse dismissal and Escape; production dialogs should add focus restoration and any workflow-specific validation when they are introduced.
- Status badges must be paired with status text, not color alone.
- Mobile drawer includes a labelled close control and overlay dismiss action.
- `prefers-reduced-motion` disables nonessential animation.

## States

- **Loading:** neutral skeleton rows, not invented totals.
- **Empty:** calm explanation plus a relevant non-destructive action.
- **Error:** describes recoverability and offers retry; final server errors must later include a safe correlation ID.
- **Success:** future mutations should use persistent confirmation near the affected record, not transient-only feedback.

## Calendar/scheduling pattern

The calendar has staff lanes, time gutter, branch/date context and status-colored cards. It is a visual contract only: conflict checking, capacity, appointment lifecycle and branch authorization remain server-side future work per the PRD.
