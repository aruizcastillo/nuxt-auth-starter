# Testing

## Validation scope

Choose checks according to the change; these are separate validation paths:

| Command | When to use it |
| --- | --- |
| `pnpm test:run --project unit` | Quick feedback from database-independent unit tests. |
| `pnpm test:run` | Full integration validation, including the HTTP tests' own compilation and test database access. |
| `pnpm build` | Validate the actual production compilation when relevant, including before deployment. |

Run lint and typecheck when relevant to the change. The full suite builds its own test server; it does not reuse `.output` and does not require a preceding `pnpm build`. A separate production build is not an automatic follow-up to every full test run. Run both when both kinds of evidence are needed. For documentation-only changes, review the diff and affected references.

## Test projects

`vitest.config.ts` defines `unit` (Node, pure configuration and auth-boundary tests), `nuxt` (Nuxt runtime via `defineVitestProject`), and `e2e` (Node plus `@nuxt/test-utils/e2e`, a real built Nitro server). The lockfile resolves Vitest 4.1.11 and Nuxt Test Utils 4.3.3. No browser harness, coverage gate or required CI workflow is implemented.

Use the [README command table](../README.md#development-commands) for lint, typecheck, unit tests and build. `pnpm test:run` includes database mutations; it requires the explicit disposable target below. Missing infrastructure fails rather than silently skipping the suite. No Markdown-specific validation script exists.

## Authentication and account form coverage

`pnpm test:run --project nuxt` mounts the auth pages and forms with real field components, validation and localization. Mutation responses are mocked at the native auth client boundary. Cases cover field errors and focus, password bounds and whitespace, transitions to verification, one-time email prefill, generic email acknowledgements, duplicate submits, the HTTP 429 retry interval, password confirmation and token removal after reset.

The same project exercises the user menu outside the sidebar, its localized actions and initials, and the shared account request and retry. The sign-out tests cover duplicate submissions, a failed request with an active session, an unavailable session lookup and a lost response after the session ends. They verify that account and navigation data are cleared before leaving, a pending profile save is discarded, and protected navigation works after a new sign-in.

Profile tests cover the Unicode name limit, localized field errors and focus, draft retention and duplicate submissions. They also cover a confirmed save followed by a failed account read, a read-only retry that updates both the form and menu, and isolation from late responses after a session switches users.

For a local browser check, sign in with a disposable verified account, reload `/app/account` and open `/app/account?tab=profile` in a second tab. Sign out from the first tab. Check that the second tab reaches sign-in with its return destination. Go back in the first tab and revisit Account, then reload. Each visit after sign-out should leave account data unavailable. Automated browser coverage belongs to [Phase 9](roadmap/roadmap.md#phase-9).

## Hybrid rendering checks

Run `pnpm lint`, `pnpm typecheck`, `pnpm test:run --project unit test/unit/safe-redirect.test.ts` and `pnpm build` for Phase 6.1.1. Inspect the built HTML and payloads for `/`, `/sign-in`, `/register`, `/verify-email`, `/forgot-password` and `/reset-password`. Preview the server build and verify that both private routes return a generic client entry, and that recovery retains its cache and referrer headers. In a browser, open a recovery link and check that the form renders after hydration. Check [locale selection](i18n.md#locale-selection) on direct entry, navigation between public and private routes, and reload.

## Email transport coverage

`test/unit/resend.test.ts` exercises the isolated Resend sender with an injected fetch function and native `Response` objects. It covers acceptance and payload shape, configurable sender, malformed JSON and success schemas, key/permission errors, sender rejection, HTTP 429, provider failures, network errors, sanitized exceptions and absence of automatic retries/logging. Two tests exercise the real ten-second abort deadline while waiting for headers or consuming a stalled body. No emails are sent and no Resend credentials or database are needed for these tests. Run `pnpm test:run --project unit`.

`test/unit/email.test.ts` checks transport selection, including missing and empty development settings, strict configuration validation, sanitized events and provider failures. Runtime unit cases cover shared transport across requests, per-event registration for console and provider delivery, rejection observation and registration failure without detached I/O. Mounted HTTP tests exercise Nitro lifecycle and real sessions.

## HTTP coverage

The mounted HTTP suite still contains expectations for the previous `/account` route, personalized SSR and server-rendered session redirects. These expectations are pending review in [Phase 6.1](roadmap/roadmap.md#phase-6-1) before running full authentication acceptance. The API tests still cover the mounted authorization boundaries.

`test/e2e/auth-server.test.ts` builds and starts Nitro against the explicitly allowlisted disposable database. The suite registers its own email fixture. The fixture plugin runs before the application's scanned startup plugin, so the initialized sender captures only intercepted provider fetch.

Credential tests cover validation, bounds, native normalization/hash persistence, generic duplicate registration, cookie attributes, expiry and sign-out. Successful credential sessions follow captured native verification links; database flags are never used to bypass verification. The registration callback returns to the sign-in page with the requested destination, including its query and fragment. The suite checks the invalid-link notice and account fallback. Registration and verification create no session; sign-in before verification returns 403.

The key Node lifecycle test blocks the transport, receives signup/resend HTTP acknowledgements with provider work still pending, then releases and observes acceptance. It compares anonymous resend acknowledgements for pending, verified and unknown addresses. Recovery covers the SSR response for a reset link, expired and used callbacks, revocation of earlier sessions for the affected account and preservation of an unrelated session. The previous password fails and the new password allows sign-in. Provider rejection and a real ten-second timeout preserve generic recovery responses and allow subsequent verification. Unit transport tests retain the other error classifications.

The mounted `/api/account` tests cover guest, expired and revoked sessions, forged headers, exact user projection, invalid queries and private cache headers. The verification-policy regression uses a real unverified session created with a test-specific Better Auth configuration. A unit check covers lookup-error propagation.

The mounted profile test verifies that the native update persists a normalized name and exposes it in the session, account projection and localized SSR page. It checks guest denial and the strict body error code against the actual Better Auth handler, then verifies the persisted projection for both accounts. It signs out the edited account and replays its former cookie against both the account API and the SSR page while the second account remains active. The expiry test checks the same protection for an expired cookie.

The SSR tests request the account page for two independent users and a guest concurrently, with a Vercel-style inferred URL present. They check private cache headers, session-token exclusion from the HTML, redirects and access to public verification and recovery routes. They also check the public Account link, default layout isolation and the correct user menu in expanded and collapsed sidebars. Unit tests cover the shared redirect policy.

The separate development fixture boots real Nuxt without either provider setting. It registers an account, checks that sign-in is blocked before verification, then completes verification and password reset through the native links printed to the server's terminal. The e2e project runs files sequentially because development startup regenerates root `.nuxt` types while the production fixture compiles against them. Run the suite in a checkout without an active Nuxt development server so the fixture can acquire the project lock.

Native production rate limiting stays enabled. The POST helper honors its actual retry header once and fails if rejected again. Longer email-case deadlines allow that backoff; they do not relax assertions. Cold Windows builds retain the ten-minute setup allowance.

Full HTTP tests do not establish serverless lifetime, real inbox receipt, browser hydration or complete accessibility. See [deployment acceptance](deployment.md#background-tasks).

## Test target and commands

The current integration test setup deliberately remains Neon-specific. Its branch allowlist and connection workflow validate the reference provider; they are not requirements of the application's PostgreSQL contract. A provider replacement must adapt this setup before running the suite. Provider-neutral integration coverage remains future work.

`test/helpers/auth.ts` is the canonical allowlist for the branch label, exact pooled endpoint and database path. Provision a separate disposable target, verify its Neon identity, and deliberately update that allowlist if it is replaced. Environment configuration alone cannot authorize an arbitrary database. Never point the suite at development or production.

The ignored `.env.test` is the single local test configuration file. The current Vitest configuration loads it through Nuxt Test Utils when preparing its Nuxt project. Existing process variables take precedence, so use a fresh shell without development or production database overrides. The test target guard still validates the effective values before database access.

Create `.env.test` with the established variable names and values for the verified disposable target:

```dotenv
NEON_BRANCH=test
NUXT_DATABASE_URL=<pooled test URL>
DATABASE_URL=<same pooled test URL>
DATABASE_URL_UNPOOLED=<direct URL for the same test database>
```

The e2e setup supplies its own ephemeral auth secret, canonical HTTPS origin and dummy Resend configuration for the test-only provider fixture. Check branch, endpoint and database against the allowlist before migrating; the migration command does not invoke the test guard.

For migrations in a fresh PowerShell session with no pre-existing database overrides:

```powershell
$env:DOTENV_CONFIG_PATH = '.env.test'
pnpm db:migrate
```

For tests, the current configuration loads `.env.test` automatically:

```powershell
pnpm test:run
```

Close that shell when finished so later development commands do not inherit test settings. Missing/wrong test configuration fails explicitly; it does not skip integration checks. `pnpm test:run --project unit` runs the database-independent unit tests.

The separate Node e2e project uses `@nuxt/test-utils/e2e` to build and start a real Nitro server. An ephemeral secret and HTTPS canonical origin exercise secure cookie attributes; local HTTP transports requests to the test server while explicitly replaying its issued cookie. Tests create unique accounts through the mounted Better Auth endpoints and clean only those accounts and their sessions/credentials. No tables are truncated. Verification is completed through captured links before credential session assertions.

## Migration validation

Use a verified empty disposable database, apply the committed migrations, inspect core tables/constraints/indexes and Kit history, then run migrate again and confirm it is a no-op. Do not reset a branch from a populated parent and call that an empty replay. 

For drift checks, use a disposable checkout: regenerate and format the auth schema as described in [database](database.md#auth-schema-and-generation), run `pnpm db:generate`, and inspect for unexpected schema or migration changes. Do not rewrite applied migrations or commit drift automatically. CI automation and browser coverage remain in [Phase 9](roadmap/roadmap.md#phase-9); real-provider/deployment acceptance belongs to [Phase 11](roadmap/roadmap.md#phase-11).
