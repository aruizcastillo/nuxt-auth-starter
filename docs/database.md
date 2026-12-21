# Database

## Contract and reference provider

PostgreSQL is the persistence requirement. Drizzle owns the typed schema, relations, queries and migrations; Better Auth owns authentication and its persisted models. These are independent of the hosting provider.

Neon is the reference provider. The reference integration uses Neon CLI, isolated branches and the pooled/direct connection workflow. See [Using another PostgreSQL provider](../README.md#using-another-postgresql-provider) for the replacement procedure.

## Runtime integration

`server/database/index.ts` is the public client boundary. It exports `createDatabase(databaseUrl: string)` and `Database = ReturnType<typeof createDatabase>`. Runtime auth, auth tooling and test helpers import through this entry point rather than directly from the provider. The type follows the selected implementation and preserves Drizzle's inference; it is not a generic driver interface.

`server/database/providers/neon.ts` uses the TCP driver bundled at `drizzle-orm/postgres` in Drizzle ORM 1.0.0-rc.6. It configures `ssl: 'verify-full'` to verify the certificate and hostname, including when a Neon URL contains `sslmode=require`. The factory creates the pool without opening connections. The driver detects Neon's transaction pooler and manages broken connections and reconnection.

`server/database/runtime.ts` validates the private `useRuntimeConfig()` URL on first use and shares the database and `db.$client` across requests within one Nitro instance. The pool allows four connections, with a five-second connect timeout, a ten-second acquisition timeout and a five-second idle timeout. Nitro awaits `db.$client.end()` during its `close` hook. Auth instances and their email callbacks are request-scoped. See [deployment](deployment.md#current-support) for Vercel acceptance.

`server/database/schema/index.ts` owns the provider-independent `authTables` mapping and composed relations: full `defineRelations(authTables)` entries followed by generated `authRelations`. This keeps regeneration separate from application composition. The auth adapter imports the table mapping directly. See [ADR 006](decisions/006-postgres-tcp.md) for the driver and transaction decision.

## Environment convention

[README](../README.md#environment-configuration) is the canonical variable and setup reference. `drizzle.config.ts` loads `dotenv/config` independently of Nuxt. When `DATABASE_URL_UNPOOLED` is set, the config supplies a one-connection TCP pool with `verify-full` via Kit's `dbCredentials.client`. This selects the direct TCP path for Neon. Pool construction keeps schema generation offline, and Kit owns command-specific credential requirements.

Nuxt and Kit use `.env` by default. Explicit Neon pulls target that file and preserve unrelated entries; synchronize the Nuxt URL after pulling. Existing process variables can override file values. Environment isolation and deployment loading are described in [deployment](deployment.md).

## Auth schema and generation

The generated schema contains `user`, `session`, `account` and `verification`: 34 columns, four primary keys, unique user email and session token constraints, three lookup indexes, and two user foreign keys with cascade deletion. Generated token/password fields, timestamps and model names are preserved. Better Auth supplies session/account update timestamps; they intentionally have no SQL default. There are no domain/plugin tables.

`server/auth/cli.ts` loads dotenv, uses the domain parsers and calls the same auth factory outside Nuxt. Client construction does not connect to the database. Run the locally installed CLI and format its generated TypeScript:

```sh
pnpm auth:generate --yes
pnpm exec eslint server/database/schema/auth.ts --fix
```

The script uses the `auth` development dependency resolved by `pnpm-lock.yaml` and writes `server/database/schema/auth.ts`. Runtime and CLI both consume the generated mapping. For credential-free schema generation, use a fresh PowerShell session with placeholder connection settings:

```powershell
$env:NUXT_DATABASE_URL = 'postgresql://schema:schema@localhost/schema'
$env:NUXT_BETTER_AUTH_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$env:NUXT_BETTER_AUTH_URL = 'https://schema.example.test'
pnpm auth:generate --yes
pnpm exec eslint server/database/schema/auth.ts --fix
```

Close that shell before selecting a real migration/test target. The committed migration is `server/database/migrations/20260910134024_bumpy_baron_strucker/`, containing `migration.sql` and Kit's `snapshot.json` (version 10). `drizzle.__drizzle_migrations` is Kit-owned bookkeeping.

## Migration procedure

Drizzle Kit 1.0.0-rc.6 owns migration generation and metadata. Its installed types and `generate --help`/`migrate --help` confirm the existing configuration and commands. Keep:

- Schema: `server/database/schema/*.ts`.
- Migrations: `server/database/migrations`.
- Scripts: `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:push`, `pnpm db:studio`.

The versioned workflow is explained in [ADR 004](decisions/004-versioned-migrations.md); the setup commands are in [README](../README.md#database-setup). Before migration, verify the database endpoint and role against the intended target; with Neon, also identify the project and branch. Confirm backups/recovery arrangements and review destructive statements and data transformations. Kit uses the direct `DATABASE_URL_UNPOOLED` for database access, independently of the private Nuxt runtime override. Kit loads dotenv outside Nuxt and does not share a runtime abstraction with the application.

For a schema change:

1. Change the typed schema under `server/database/schema/` (regenerate auth-owned schema through its CLI).
2. Run `pnpm db:generate`.
3. Review and commit every generated SQL and metadata artifact.
4. Run `pnpm db:migrate` against the explicitly selected target.

See [testing](testing.md#migration-validation) for empty-target replay, catalog inspection, idempotence and drift checks.

References: [Drizzle 1.0.0-rc.6](https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v1rc6), [Neon TLS](https://neon.com/docs/connect/connect-securely), [Kit generate](https://orm.drizzle.team/docs/drizzle-kit-generate), [Kit migrate](https://orm.drizzle.team/docs/drizzle-kit-migrate).
