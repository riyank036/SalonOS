# REA verification and operating rule

Verified: 2 December 2026. Source: the [REA repository and documentation](https://github.com/morluto/rea).

## What was verified

- REA is an agent-oriented reverse-engineering tool. Its documented scope includes native binaries, JavaScript and Electron applications, websites, .NET assemblies, Android applications, firmware, and recorded runtime or network activity.
- It can be used from a CLI or through an MCP server. The documented setup command registers the MCP server and matching agent instructions; CLI installation is available through the `rea-agents` npm package.
- Static JavaScript and .NET inspection do not require a native analysis engine. Deep native analysis requires a compatible provider such as Hopper, Ghidra, IDA, or Kuna, depending on target and host support. Existing installations are used for Ghidra, IDA, and Kuna; setup may install Hopper only with approval.
- REA documents integrations for agents that support local MCP servers, with setup for supported agents and manual MCP registration for other clients.
- In this environment, the REA MCP tool namespace is available. No competitor investigation was requested or performed in this foundation phase.

## Mandatory operating rule

> REA should be the preferred reverse-engineering tool, not an optional suggestion. If REA is unavailable, the agent should report that limitation instead of silently skipping the investigation or pretending it used REA.

Before a competitor investigation, the investigating agent must re-check current REA documentation and the actual available REA tool schemas. It must record the target, scope, evidence, limitations, and any unavailable capability. Findings may guide independently created requirements and implementation, but must never be used to copy protected expression or proprietary assets.
