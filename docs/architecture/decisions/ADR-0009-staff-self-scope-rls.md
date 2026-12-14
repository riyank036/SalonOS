# ADR-0009: Resolve linked staff scope without recursive RLS

- Status: Accepted
- Date: 2026-12-05

## Context

Linked stylists need access to their own profile, branch assignment, schedule, and leave. The profile visibility policy also checks branch assignments for managers. A direct policy join from assignments back to profiles creates an RLS recursion cycle.

## Decision

Use a narrowly scoped PostgreSQL SECURITY DEFINER predicate that checks whether the authenticated user's current profile is linked to a specific staff profile in the same organization. It returns only a boolean, has a fixed empty search path, takes only the organization and staff IDs, and is executable by authenticated users only. Use it in the assignment read policy; keep the remaining table policies in their existing tenant and branch model.

## Consequences

- A linked stylist can read only their own assignment and schedule records for branches permitted by their membership.
- The helper reveals no profile columns and cannot be used to test links for another user.
- Policy tests cover linked self-read, manager branch scope, receptionist denial, and cross-tenant isolation.
