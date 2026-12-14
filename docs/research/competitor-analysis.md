# Competitor analysis: DINGG public surface

Research date: 2026-12-02. Competitor reference only. This analysis does not copy code, visual design, brand assets, or proprietary workflows.

## Executive reading

DINGG publicly positions itself as an all-in-one, India-oriented operating system for salons, spas and beauty clinics: it claims to join booking, GST billing, payments, memberships, staff commission, inventory, marketing, reporting and WhatsApp/AI interaction. Its public help centre corroborates that these modules are documented as user tasks, but not that each works in every configuration. The competitive implication is not “match every module”; it is to earn a narrower, more trustworthy first workflow before expanding.

## Feature comparison

| Workflow area | DINGG public evidence | Evidence classification | SalonOS AI implication | Confidence / caveat |
| --- | --- | --- | --- | --- |
| Appointments and walk-ins | Homepage and salon page claim shared calendar, online booking, waitlist, desired stylist, rooms/machines and walk-ins. Help centre documents calendar, booking events, check-in, service start/complete and appointment reassignment. | Marketing claim + documented information | MVP must support a front-desk-safe calendar, walk-in capture and capacity checks before pursuing autonomous AI booking. | Strong evidence of market expectation; behavior not independently tested. |
| Customer records and retention | DINGG claims history, notes, preferences, formulas, spend, follow-up, segments, feedback and campaigns. Help documents clients, notes, history, forms, family and enquiry follow-ups. | Marketing claim + documented information | A lightweight structured customer timeline and rebooking/follow-up queue have more immediate value than a broad CRM dashboard. | Data quality and consent workflows unknown. |
| POS and payment collection | DINGG claims GST invoices, UPI/card/cash, split payments, tips, partial payments, due collection and invoice WhatsApp delivery. Help documents these invoice tasks. | Marketing claim + documented information | Indian checkout needs payment allocation, due tracking and immutable change history; a tax engine must be separately validated. | Payment-provider integrations and compliance scope unknown. |
| Packages and memberships | DINGG claims plans, wallets, packages, vouchers, loyalty, family sharing and cross-branch balance honoring; help documents redemption and history. | Marketing claim + documented information | High business value but accounting, redemption and cancellation edge cases make it unsuitable for the first thin MVP. | Exact financial treatment, consent and fraud handling unverified. |
| Staff operations | DINGG claims schedules, attendance, commissions, incentives, targets, tips and payroll inputs. Help documents salary, commission, permissions and attendance. | Marketing claim + documented information | Start with staff availability/assignment and auditable commission-ready attribution; defer payroll. | Commission-rule breadth is a differentiator but a complexity trap. |
| Inventory | DINGG claims auto-consumption, stock alerts, supplier orders, branch transfers, lots/expiry and audits. Help documents product, supplier, order, stock adjustment and auto-consumption tasks. | Marketing claim + documented information | Inventory should begin only after bills/services reliably generate traceable product-consumption events. | Actual stock accuracy depends on disciplined intake/counting; unverified. |
| Owner controls and analytics | DINGG claims owner app, branch reporting, audit log, live numbers and 120+/130 reports. Help documents report categories. | Marketing claim + documented information | Provide a small operational dashboard and audit trail before a large report catalog. | Count and report definitions are unverified. |
| WhatsApp and AI | DINGG claims 24/7 WhatsApp AI answers, availability-aware booking/rescheduling, reminders and marketing. | Marketing claim | An AI assistant is table stakes in positioning, but it must not create bookings or give pricing/policy answers without grounded data and escalation. | No conversation quality, language coverage for India, safety controls or availability behavior was independently observed. |

## Publicly described pricing and packaging

- **India-facing DINGG position — public marketing claim:** yearly subscription based on branches and modules, with no commission on own bookings; message credits and gateway charges are described as separate on the homepage.
- **India price card — unknown / unverified:** no INR plan/pricing table was located on reviewed official India pages. Do not quote or infer a price.
- **Global page — public marketing claim, not India pricing:** DINGG states subscriptions from US$149/month, with plan/team/location-dependent pricing. This is not transferable to the India product.
- **Market signal — reasonable inference:** opaque enterprise-style quoting creates an opening for transparent, branch-appropriate pricing and visible add-on/message costs, provided unit economics can support it.

## Competitor gaps that cannot be claimed

The reviewed sources do not establish whether DINGG lacks any particular capability, whether its AI works reliably, how it handles outages, whether it supports Gujarati/Hindi conversations, whether it is offline-capable, or which features are plan-gated. These are **unknown / unverified**, not gaps.

## Research ethics boundary

No authenticated DINGG account, API, source bundle, app package, or protected interface was accessed. REA was used only for an allowed public landing-page controlled replay recorded in [research-sources.md](research-sources.md).
