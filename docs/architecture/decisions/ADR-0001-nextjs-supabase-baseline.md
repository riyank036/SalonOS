# ADR-0001: Use a Next.js and Supabase baseline

- Status: Accepted
- Date: 2026-12-02

## Context

SalonOS AI requires a TypeScript web application, server-side backend capabilities, PostgreSQL, authentication, tenant-safe data access, and an incremental path to object storage.

## Decision

Use Next.js App Router with TypeScript for the web and server-side application architecture. Use Supabase for PostgreSQL, Auth, and Storage when a feature requires it. Use documented Supabase SSR client patterns when authentication is introduced.

## Consequences

- The project has one primary application boundary while product capabilities are still evolving.
- PostgreSQL and Supabase RLS are first-class architectural concerns, not incidental persistence details.
- Package versions will be selected and locked only when the application scaffold is approved, after verifying current compatibility.
