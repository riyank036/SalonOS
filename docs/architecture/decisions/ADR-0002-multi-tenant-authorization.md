# ADR-0002: Enforce tenant isolation in two layers

- Status: Accepted
- Date: 2026-12-02

## Context

SalonOS AI will store data for multiple organizations, and organizations may have multiple branches. Incorrect scoping would expose sensitive customer and commercial data.

## Decision

Authorize every access on the server through an explicit RBAC and organization/branch scope. Enforce the corresponding data boundary with PostgreSQL RLS policies. Frontend controls do not satisfy either requirement.

## Consequences

- Future schema design must clearly assign organization and, where applicable, branch ownership.
- Every relevant table, view, function, storage policy, and data-access path requires a security review and tenant-isolation tests.
- Privileged database access and secret keys are server-only, narrowly used, and auditable.
