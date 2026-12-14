# ADR-0007: Record catalogue changes with database triggers

- Status: Accepted
- Date: 2026-12-05

## Context

Service and category changes need an audit record that is committed or rolled back with the data change. Application-only logging can miss mutations made through an authorized direct database API call, while authenticated clients have no direct permission to insert audit rows.

## Decision

Use one narrow `SECURITY DEFINER` trigger function for service categories, services, branch service settings, and service-staff eligibility. The function uses an empty `search_path`, derives the actor exclusively from `auth.uid()`, accepts no caller-provided event or JSON, and writes a small allowlisted set of non-secret fields into the existing append-only `audit_logs` table. Revoke direct execute permission; only table triggers invoke it. All catalogue RPCs remain `SECURITY INVOKER` and rely on authenticated grants plus RLS.

## Consequences

- Audit inserts participate in the same database transaction as the catalogue mutation.
- Application users cannot forge the actor or directly add, update, or delete audit rows.
- New audited tables must be explicitly added to the allowlist and receive reviewed RLS and grant policies.
- The definer function is a security-sensitive database object and must be included in database policy tests and migration review.
