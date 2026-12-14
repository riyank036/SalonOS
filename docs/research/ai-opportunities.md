# AI opportunities: assist first, automate only with controls

Research date: 2026-12-02.

## Market signal, not proof

DINGG publicly markets a WhatsApp AI assistant that answers customer messages, shares service/pricing/timings, checks availability, books/reschedules, and provides stylist briefings. This is a **public marketing claim**. REA did not inspect or verify the assistant’s logic, quality, safety, language coverage, data access or booking behavior. The market signal is that AI-assisted messaging is a visible competitive expectation; autonomous operation is not yet a proven SalonOS requirement.

## Opportunity map

| Use case | User value | Automation level | Data needed | Major risk | MVP recommendation |
| --- | --- | --- | --- | --- | --- |
| Receptionist draft replies | Faster response to routine availability/policy questions | Draft; human sends | Approved service menu, hours, policies | Incorrect price/policy, tone, privacy | Pilot after reliable source-of-truth data exists |
| Customer booking assistant | 24/7 intent capture and slot suggestion | Guided; human confirmation initially | Availability, service duration, staff/branch rules | Wrong booking, conflict, no-show/expectation mismatch | Defer autonomous confirmation |
| Stylist pre-visit summary | Less searching; more continuity | Read-only summary | Customer-approved history/notes | Sensitive data exposure, hallucinated recommendations | Evaluate with minimal, role-scoped data |
| Owner daily brief | Faster attention to anomalies | Advisory | Audited appointment/invoice/payment events | Misleading financial conclusion | Pilot only after daily close reconciles |
| Follow-up draft | Better rebooking consistency | Draft; approval needed | Consent, service history, campaign rule | Spam, consent breach, inappropriate targeting | Defer sending; prototype copy review |
| Invoice/supplier data extraction | Reduce manual entry | Assisted extraction + required human review | Images/documents, product catalog | Incorrect money/product data, privacy | Defer until secure document workflow is justified |
| Inventory anomaly explanation | Focus counts and approvals | Advisory | Count/adjustment/consumption history | Bad data presented as certainty | Defer until inventory input quality is proven |

## Guardrails before any customer-facing AI

1. **Ground responses in approved business data.** Availability, prices, hours, policies and package balances must come from authoritative server-side records, not model memory.
2. **Separate drafting from action.** Initial AI output should create a reviewable draft or proposed booking; a person or deterministic rule performs any durable write.
3. **Require explicit tenant and branch context.** The assistant must never infer tenant context from conversation text alone.
4. **Use least-privilege data.** Do not provide broad customer lists, financial reports or unneeded notes to an AI request.
5. **Preserve consent, opt-out and channel policy.** Messaging must have recorded consent/opt-out state and provider-template controls before sending.
6. **Log enough to investigate.** Record source data version/identifiers, tool/action, actor (human/AI), outcome and any human override without storing unnecessary sensitive prompt content.
7. **Provide a human escape hatch.** Customers and staff need an easy route to a receptionist; uncertain AI must escalate rather than invent.
8. **Evaluate multilingual use deliberately.** English, Hindi and Gujarati customer conversations are product requirements, not evidence that translation, transliteration or speech recognition is ready. Test each high-risk intent separately.

## AI-specific validation questions

- What percentage of inbound customer messages are repetitive enough to automate safely?
- Which answers require a receptionist because they depend on nuanced service suitability, price negotiation, availability exceptions or personal rapport?
- Do customers prefer Hindi, Gujarati, English, mixed language, or transliteration by city/customer segment?
- What error rate is tolerable for a booking suggestion, and who resolves a mismatch?
- Does the assistant improve response time/rebooking enough to justify message, model and review cost?
- Which customer data feels helpful in a stylist summary, and which data should never surface without explicit consent?

## Recommendation

Do not introduce a separate FastAPI service during the foundation/MVP stage solely to label the product “AI.” Begin with evidence-producing operational events and a small, human-reviewed assistant experiment after the calendar, customer record, permissions and audit trail are reliable. Any later service proposal belongs in Prompt 03 and must state data flow, tenant controls, evaluation set, failure modes, monitoring, retention and operational cost.
