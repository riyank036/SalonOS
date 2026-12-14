# Salon workflows worth designing around

Research date: 2026-12-02. Workflows combine DINGG’s documented task inventory, its public claims, and analyst synthesis. A workflow is not evidence that all salons operate identically.

## 1. Owner: configure, supervise, correct

1. Define branches, business hours, services, prices, staff eligibility, rooms/resources and payment/tax settings.
2. Review the day: bookings, walk-ins, cancellations, sales, outstanding dues, staff utilization and exceptions.
3. Investigate exceptions: discount, invoice edit/cancel, payment-mode change, manual stock adjustment, package redemption and staff attribution.
4. Close the day and compare branch performance.

**Evidence:** DINGG’s help centre documents branch switching, business hours, services, invoice settings, reports, permissions and staff administration (**documented information**). Its homepage claims audit logs and live owner views (**public marketing claim**).

**Design requirement (reasonable inference):** owners need exceptions and decisions, not just a dense report catalog. Every money-affecting correction should explain who changed what, why, and its before/after amount.

## 2. Receptionist: book to check-out

1. Identify an existing customer or create a minimal profile.
2. Capture request: service(s), preferred staff, date/time, branch and any resource/room requirement.
3. Offer available slot, record confirmation/deposit policy and send confirmation.
4. On arrival, check in; reassign staff or adjust sequence when walk-ins, delays or cancellations happen.
5. Mark service progress, collect service/product line items, apply an authorized discount, accept one or more payment methods and issue receipt/invoice.
6. Record next-visit intent, feedback link and any balance due.

**Evidence:** DINGG help documents booking, rescheduling, assignment, check-in, service completion, split invoice, discounts, split/partial payments, dues and receipt history (**documented information**).

**Risk to solve:** front desk has the highest interruption rate. A workflow that requires re-entry across calendar, client record and POS will cause bypasses (**reasonable inference**).

## 3. Stylist or therapist: prepare, perform, rebook

1. See today’s assigned services, time, customer history and notes relevant to the service.
2. Confirm or update consultation/consent details where appropriate.
3. Start/complete service; record the staff attribution and, later, approved product consumption or formula notes.
4. Recommend aftercare and next service; request rebooking rather than relying on memory.

**Evidence:** DINGG publicly claims client-history/formula briefing and staff assignment, while its help documents staff/service assignment and service-status actions (**marketing claim + documented information**).

**Design requirement (reasonable inference):** keep stylist interaction short and service-contextual. Do not turn it into a general administrative console.

## 4. Customer: discover, book, attend, pay, return

1. Discover service, price range, policy, branch and available time through web, QR, phone or WhatsApp.
2. Select service and suitable staff/time, receive confirmation and reminders.
3. Arrive, receive service and pay through the locally expected method.
4. Receive invoice/aftercare/feedback request and a relevant next-visit reminder.

**Evidence:** DINGG claims booking pages, WhatsApp/SMS reminders, UPI/card/cash and WhatsApp invoices (**public marketing claim**).

**Unknown / unverified:** which steps create the most booking abandonment, what customers regard as acceptable for deposits, and whether customers prefer Hindi/Gujarati messaging in the target cities.

## 5. Billing, payment and day close

| Control point | Why it matters | Research implication |
| --- | --- | --- |
| Service/staff attribution | Drives commission and performance views | Must be captured before invoice finalization, with explicit correction policy. |
| Multiple/partial payment | Common counter scenario | Payment lines need sum-to-total checks, balance state and later settlement reference. |
| Discount and cancellation | Revenue leakage/fraud risk | Require reason, actor, time and audit event. |
| GST/tax invoice | India operating requirement | Validate actual tax/legal configuration with an accountant and target customers before build. |
| Day close | Cash reconciliation and owner trust | Produce a reconciled exception list, not just a sales number. |

DINGG documents many of these in invoice help articles (**documented information**). Exact legal and fiscal implementation requirements are **unknown / unverified** in this research and require expert validation.

## 6. Inventory and supplier loop

1. Receive or adjust stock with supplier, quantity, cost and branch context.
2. Map consumables to services where the operational discipline exists.
3. Consume stock from completed/billed service and retail sale events.
4. Count, investigate variance and approve adjustment.
5. Reorder based on agreed thresholds and supplier lead time.

**Evidence:** DINGG help documents suppliers, purchase orders, auto-consumption, stock adjustment and product/consumption history (**documented information**).

**Design caution (reasonable inference):** auto-consumption is only trustworthy after a salon agrees recipes/units and staff actually record exceptions. Inventory must not be sold as “real-time” before its inputs are controlled.
