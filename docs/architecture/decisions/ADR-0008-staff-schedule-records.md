# ADR-0008: Store weekly staff schedules and branch-local exceptions

- Status: Accepted
- Date: 2026-12-05

## Context

The existing staff profile and branch assignment records are the foundation for service eligibility. The Staff module needs recurring weekday hours, weekly days off, in-shift breaks, and dated leave/unavailability while preserving tenant and branch scope.

## Decision

Extend the existing staff profiles with employee contact and job-title fields. Store one recurring schedule rule per staff member, branch, and weekday. Store the recurring break intervals as a small JSON array on that rule and validate each interval in PostgreSQL against the shift and the branch's operating hours. Store dated exceptions as timestamp intervals converted from branch-local dates/times using the branch IANA time zone. Keep authorization roles on organization memberships; the staff profile's optional member link is an identity association only and never grants access.

Branch managers can manage schedules and leave only for assigned branches. Owners and admins can manage profiles and branch assignments organization-wide. Stylists can read their linked profile and schedule only. Schedule and leave mutations run through transactional, server-authorized actions and are reinforced by RLS and database constraints.

## Consequences

- Appointment availability can use one indexed weekly rule per weekday plus date exceptions.
- Branch local time interpretation is explicit and DST-aware at the database boundary.
- PII and free-text leave reasons are excluded from audit details; contact values and reason text are not copied into logs.
- The schedule validation trigger and audit trigger are security-sensitive database functions and require RLS, tenant, branch, overlap, and actor-attribution tests.
- Leave approvals and staff account invitations are not included in this module; managers record approved leave directly, and account provisioning remains separate.
