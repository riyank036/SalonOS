# ADR-0006: Persist resumable organization onboarding

- Status: Accepted
- Date: 2026-12-04

## Context

The approved product flow must survive interruption between organization creation, salon details, first branch, weekly hours, and service categories. The existing schema specification had no durable progress record or branch business-hours relation, so progress inferred only from browser state could not reliably resume or prevent duplicate organizations/branches.

## Decision

Extend the existing public PostgreSQL schema with `organization_onboarding` and `branch_business_hours`. Keep the existing organization, branch, membership, and service-category entities as the sole source of truth. Store one in-progress onboarding aggregate per owner and link its first branch by a composite organization/branch foreign key. Create the organization, owner profile, membership, onboarding state, and initial audit event atomically in an authenticated database function. Create or update the first branch under a row lock on its onboarding state. Complete onboarding only after one branch has exactly seven weekday rows and at least one active category.

RLS remains enabled on every exposed table. A small set of `SECURITY DEFINER` helper/RPC functions is justified to avoid recursive membership policies and to make initial provisioning/idempotency atomic. Each function pins an empty `search_path`, derives the actor from `auth.uid()`, checks role and tenant scope, and has execution revoked from `PUBLIC` and `anon`.

## Consequences

- An owner can resume the one in-progress setup after a reload or sign-in without creating a second organization.
- A retry of the initial branch step updates the linked branch rather than inserting a duplicate.
- Branch hours are stored per weekday and can be safely upserted during retries.
- Owners can create another organization only after completing the current setup; a future multi-organization creation flow can add an explicit idempotency key.
- The additional schema and privileged functions require pgTAP tests before the foundation gate can pass.

## References

- [Database schema](../database-schema.md)
- [Security architecture](../security-architecture.md)
- [Supabase SSR guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security)
