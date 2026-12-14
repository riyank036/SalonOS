# Research sources and evidence ledger

Research date: 2026-12-02 (Asia/Kolkata). This is desk research, not customer validation.

## Evidence taxonomy

- **Verified observation**: directly observed in the research session.
- **Public marketing claim**: a vendor statement not independently verified.
- **Documented information**: accessible product documentation or help content.
- **Reasonable inference**: conclusion drawn from the evidence; validate before product commitment.
- **Unknown / unverified**: not confirmed by the reviewed sources.

## REA verification and use

| Item | Classification | Evidence | Limitation |
| --- | --- | --- | --- |
| REA documentation, installation and integrations | Documented information | [REA GitHub repository](https://github.com/morluto/rea), accessed 2026-12-02. It documents CLI installation via `rea-agents`, MCP registration using `npx rea-agents setup`, and manual MCP registration for supported local-MCP agents. | Current available tools, not repository text, are authoritative at investigation time. |
| Supported scope | Documented information | The same repository describes analysis of native binaries, JavaScript/Electron apps, websites, .NET assemblies, Android apps, firmware, and recorded runtime/network activity. | Capability depends on input, provider, host, and installed integrations. |
| Native-analysis requirements | Documented information | REA documents static JavaScript and .NET inspection without native engines; deep native work requires a compatible provider such as Hopper, Ghidra, IDA, or Kuna. | No native target was in scope. |
| DINGG public landing URL loads | Verified observation | REA `capture_browser_scenario` evidence `ev_50bb73a556a8f18afd95bde4b837d30ccd131336368140d43fbf0ae356c3caba`, controlled replay on 2026-12-02, Chromium 158.0.8127.91. It reached `https://dingg.app/in`. | URL-only scenario capture; it does not verify features or authenticated workflows. |
| DINGG feature UI/DOM through REA | Unknown / unverified | REA browser scenario tool was available and invoked. | The first request used unsupported capture keys, and the available compact schema did not disclose accepted DOM/accessibility capture keys. A second valid URL-only scenario succeeded. No protected access, login, or attempt to infer implementation was made. Public web/documentation sources therefore supply feature evidence. |

## Public product sources

| Source | Accessed | Primary use | Classification |
| --- | --- | --- | --- |
| [DINGG India homepage](https://dingg.app/in) | 2026-12-02 | Product positioning, claimed modules, stated India-specific workflow support, public pricing posture | Public marketing claim |
| [DINGG salon management page](https://dingg.app/in/business/salon-management-software) | 2026-12-02 | Detailed claimed booking, checkout, commission, inventory and owner workflows | Public marketing claim |
| [DINGG help centre](https://docs.dingg.app/) | 2026-12-02 | Module and task inventory: calendar, invoice, client, inventory, staff, reports, marketing, settings | Documented information |
| [DINGG memberships page](https://dingg.app/in/features/salon-membership-software) | 2026-12-02 | Membership/package mechanics claimed by vendor | Public marketing claim |
| [DINGG India demo page](https://dingg.app/in/book-a-free-demo) | 2026-12-02 | Onboarding, migration and training statements | Public marketing claim |
| [DINGG public global pricing page](https://dingg.app/) | 2026-12-02 | Separate non-India price indication; used only to avoid extrapolating it to India | Public marketing claim |
| [App Advisor India comparison](https://appadvisor.in/blogs/best-salon-spa-software-india) | 2026-12-02 | Third-party market comparison and stated price-transparency observation | Third-party editorial; not independently audited |
| [The Saral salon software guide](https://thesaral.com/start-a-business/salon/software) | 2026-12-02 | Independent framing of operational pain points; used as contextual input only | Third-party editorial; not independently audited |

## Source-handling notes

- DINGG’s own site is useful for its stated scope, but it does not independently demonstrate that each advertised capability is implemented, reliable, included in every plan, or available to every Indian customer.
- The reviewed India-facing DINGG pages state that pricing is an annual subscription based on branches and needed modules, with a free demo. They do **not** publish an India price card. The global page’s “from $149/month” must not be treated as India pricing.
- Claims such as customer counts, review scores, uptime, security posture, AI quality, reduced no-shows, or report count remain public marketing claims unless independently verified.
