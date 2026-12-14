# ADR-0004: Start with a modular monolith

- Status: Accepted
- Date: 2026-12-02

## Context

The pilot needs tenant-safe scheduling, customer records, checkout and auditability. Research recommends a narrow “front desk to trusted daily close” workflow and identifies integrations/AI as later, uncertain needs. Separate services would add deployment, observability, authorization propagation and distributed-consistency cost before a concrete scaling or isolation requirement exists.

## Decision

Implement the product as one Next.js modular monolith with explicit application/domain module boundaries, PostgreSQL/Supabase as the system of record, and transactional outbox records for future asynchronous work. Do not create separate backend, queue worker or AI service for the MVP.

## Consequences

- Modules must preserve internal boundaries and avoid direct cross-module table ownership.
- Background/integration work is deferred until a durable, tenant-aware job requirement exists.
- A future service extraction requires an ADR proving responsibility, interface, data ownership, authorization, failure handling, observability and operating cost.

## Links

- [System architecture](../system-architecture.md)
- [PRD](../../product/PRD.md)
