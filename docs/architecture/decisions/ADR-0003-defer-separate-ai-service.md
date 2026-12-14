# ADR-0003: Defer a separate AI service

- Status: Accepted
- Date: 2026-12-02

## Context

The long-term product includes an AI receptionist and business assistant, but their concrete workflows, model requirements, latency constraints, evaluation strategy, and data-handling needs are not yet defined.

## Decision

Do not introduce a Python/FastAPI service in the foundation phase. Evaluate a separate service only when an approved AI requirement demonstrates a clear need beyond the Next.js server-side application.

## Consequences

- The current architecture remains simpler to operate and secure.
- A future AI-service proposal must document its responsibility, interface, data classification, authorization model, observability, evaluation, deployment, and operational cost.
