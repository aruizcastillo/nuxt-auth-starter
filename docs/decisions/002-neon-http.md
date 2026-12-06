# 002 — Use Neon HTTP for database queries

Status: Superseded by [ADR 006](006-postgres-tcp.md).

## Context

The starter requires PostgreSQL and uses Neon as its reference provider. Nuxt/Nitro requests need straightforward, stateless database access suitable for serverless deployment; there is no demonstrated need for a persistent WebSocket pool or interactive transactions.

## Decision

Use `@neondatabase/serverless` with Drizzle's `neon-http` integration in a small server-only provider factory, selected through the public database entry point. Keep schema composition and domain configuration independent of the provider. No generic database-provider interface is needed.

## Consequences

Drizzle's `neon-http` driver lacks interactive `db.transaction(callback)`, so the Better Auth adapter used `transaction: false` while this decision was in effect. Neon HTTP supports non-interactive transactions. See the [official Drizzle Neon guidance](https://orm.drizzle.team/docs/connect-neon).

The earlier adapter setting allowed a multi-operation auth write to fail after persisting part of its changes. The successor decision records how the starter provides atomic password resets and dispatches sign-up email after commit.
