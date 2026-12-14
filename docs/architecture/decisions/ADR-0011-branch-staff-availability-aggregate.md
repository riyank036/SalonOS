# ADR-0011: Branch Staff Availability Aggregate

**Status:** Accepted for implementation  
**Date:** 2026-12-05  
**Decision owners:** SalonOS architecture and product engineering

## Context

The operational dashboard must show staff available at the active branch and current time. Receptionists can manage appointments, but the approved RLS policies intentionally do not let them read staff schedules, leave records, break details, or staff booking slots directly. Returning those rows to the server or browser to calculate a count would broaden their access and expose unnecessary staff information.

## Decision

Use a narrowly scoped PostgreSQL aggregate that returns only `on_shift_count` and `available_count` for one caller-authorized organization and branch at a supplied timestamp.

- A `SECURITY DEFINER` implementation lives in the unexposed `private` schema, uses an empty pinned `search_path`, and schema-qualifies relations.
- The privileged routine checks `auth.uid()`, active organization role, and branch assignment itself. It allows the same roles that have appointment management capability.
- The exposed `public` RPC is `SECURITY INVOKER` and returns only the aggregate. The function is executable by authenticated users only; `anon` and `public` execution are revoked.
- The aggregate considers active staff with a current active branch assignment, branch-open hours, a working weekday rule, no current break, no active leave/unavailability/training exception, and no current active staff reservation for availability.
- It returns no names, contact data, leave reason, individual schedule, or appointment details. Dashboard appointment rows continue to use authenticated RLS and the existing minimized customer-name routine.

## Consequences

- Receptionists can use the operational availability summary without gaining direct schedule, absence, or booking-slot reads.
- PostgreSQL performs the calculation against the source records, so current breaks, exceptions, and reservations affect the displayed count without another persistent data model or scheduled job.
- This is a privileged database boundary and must retain explicit actor/branch authorization, narrow output, `search_path` hardening, execute grants, and database tests when edited.
- `p_at` is a query timestamp, not an authority source. The application supplies its request-time clock; the function still validates the authenticated caller and target branch.

## Alternatives considered

- Grant reception read policies on staff schedule and exception tables: rejected because it would expose individual availability and absence data beyond the aggregate need.
- Add denormalized availability state or a background worker: rejected because time-based shift and exception transitions would require scheduling infrastructure and synchronization not justified for a current dashboard read.
- Omit staff availability: rejected because it is a required operational dashboard metric.

## Verification

Database tests cover active scheduled staff, break handling, leave handling, unauthorized role denial, cross-tenant denial, and anonymous execute denial. See [the operational dashboard module](../../modules/operational-dashboard.md).

## References

- [Supabase Database Functions](https://supabase.com/docs/guides/database/functions) — reviewed 2026-12-05 for invoker/definer behavior, pinned `search_path`, and execute grants.
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) — reviewed 2026-12-05 for definer-function risk and actor/tenant scope checks.
