# 006 — Use PostgreSQL TCP for interactive auth transactions

Status: Accepted. Supersedes [ADR 002](002-neon-http.md).

## Context

Better Auth needs an interactive transaction to consume the reset token, revoke existing sessions and save the new password atomically. Registration needs the same boundary to defer verification email until the user and credential commit.

## Decision

Use the PostgreSQL TCP driver bundled with Drizzle ORM and enable transactions in Better Auth's PostgreSQL Relations v2 adapter. Keep Neon as the reference provider. Use the pooled endpoint for runtime queries and the direct endpoint for Kit, with certificate and hostname verification on both. Nitro owns the lazy bounded runtime pool. See [database integration](../database.md#runtime-integration).

## Consequences

PostgreSQL rolls back related auth writes together. Better Auth schedules register-time verification after commit and Nitro registers the resulting send with the current request. The [HTTP tests](../testing.md#http-coverage) exercise these guarantees with database failures. Vercel pool attachment and hosting acceptance are tracked in [Phase 13](../roadmap/roadmap.md#phase-13).
