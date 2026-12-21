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

`pnpm test:run --project nuxt` mounts the auth pages and forms with real field components, validation and localization. Mutation responses are mocked at the native auth client boundary. Cases cover field errors and focus, UTF-16 password bounds and whitespace, the normalized Unicode name limit at registration, transitions to verification, one-time email prefill, duplicate submits, draft retention and manual retry after HTTP 429 or a lost response. Recovery cases distinguish an unconfirmed request from a generic acknowledgement, check client-only password confirmation and verify token removal after reset.

The same project exercises the user menu outside the sidebar, its localized actions and initials, and session-aware navigation. Guard tests cover localized session loading and retry in the private layout, redirects after the native session resolves on routes with multiple middleware entries, and a single navigation with a safe return after sign-in. The sign-in form test checks that accepted credentials are cleared and duplicate submissions are blocked while the session resolves. Retrying a failed session read leaves the credential request count unchanged. Sign-out tests cover duplicate submissions, confirmed success with a stale observer, explicit rejection, and lost responses with failed or superseded session reads. They verify that confirmed session loss clears private content and pending edits before leaving, and that a late response from a previous identity leaves the current attempt and navigation intact.

Profile tests cover the Unicode name limit, localized field errors and focus, draft retention and duplicate submissions. They also cover a confirmed save followed by a failed session read, a read-only retry that updates both the form and menu, and disposal of drafts and late save responses on identity change. Both profile and sign-out tests exercise a return to the original identity within one Vue render cycle. Unit tests use the installed Better Auth observer with a simulated transport to confirm that network failures and HTTP 403 and 503 retain the previous user, while HTTP 401 and an anonymous response clear it.

## Hybrid rendering checks

Run lint, typecheck and `pnpm test:run` for the [form and session tests](#authentication-and-account-form-coverage) and the mounted [HTTP tests](#http-coverage). Build the actual production artifact with `pnpm build --target node-server --dotenv .env.prerender-check` in a shell without private runtime variables. Keep `.env.prerender-check` absent so Nuxt skips local dotenv settings during this check.

Start the compiled server on loopback with the [disposable database](#test-target-and-commands), a fresh auth secret and a matching HTTPS auth origin. Nitro accepts the temporary TLS certificate and key as PEM values in `NITRO_SSL_CERT` and `NITRO_SSL_KEY`. For local browser automation, a Node preload can install the existing [email fixture](../test/fixtures/email-provider.ts) before importing the built server and read captured links over private IPC. Use separate browser contexts and clean up the accounts created for the run.

| Check | Expected result |
| --- | --- |
| Shared HTML and payloads | `/`, `/sign-in`, `/register`, `/verify-email`, `/forgot-password` and `/reset-password` each have one prerendered document in the default language. HTTP serves the same document to a guest and two authenticated users with different preferences, without visitor cookies in the response or private data in the body. |
| Private entry and returns | `/app` and `/app/account` return generic CSR documents. Guests see pending access before being sent to sign-in. A successful sign-in preserves a safe query and fragment, and an unsafe destination falls back to `/app`. Both routes load and reload with an active session. |
| Verification and recovery | Native links resolve after hydration. The reset page sends `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`, removes the token after a successful reset and offers another request when the link has been used. |
| Locale and hydration | A supported cookie takes precedence over the browser language, with English as the fallback. An explicit choice survives SSG–CSR navigation in both directions and reload. The unprefixed URL, visible language and document `lang` agree, and the console stays free of hydration errors. |
| Session isolation | Closing session A in one tab clears its view and draft in another. Back and reload keep private data unavailable. Signing in as B in the first context shows B’s data, and an independent B session remains active. The native API rejects writes by guests and by replayed expired or revoked sessions. |

This matrix passed in Chromium on 2026-12-03 against the local production `node-server` build, with real Better Auth sessions on the disposable Neon branch and email intercepted by the fixture. The permanent browser suite and deployed cache checks belong to [Phase 11](roadmap/roadmap.md#phase-11) and [Phase 13](roadmap/roadmap.md#phase-13), respectively.

For profile and sign-out changes, open Account on desktop and in the mobile sidebar. Save a display name on desktop and verify that the editor and user menu show the updated name. Leave a new draft in that tab and sign out from the mobile menu in the other tab. Return to the desktop tab and check that its draft and private content are gone. Reload the independent user's Account page to confirm their session remains active.

For form changes, use the same local build and browser procedure. Open each auth route and Account in English and Spanish. Exercise Nuxt i18n's `setLocale()` with a validation error visible and verify that the text changes while the draft stays intact. At 320 CSS pixels, check that translated actions fit within their cards. Submit with Enter, confirm that invalid submission focuses the first invalid input, and check its label and error association. Check live status during submission, focus on completion and focus return after Escape closes the user menu. Complete both credential flows using the fixture's verification and recovery links. Use a fresh browser profile with a saved disposable credential to verify native autofill and sign-in on direct entry.

## Email transport coverage

`test/unit/resend.test.ts` exercises the isolated Resend sender with an injected fetch function and native `Response` objects. It covers acceptance and payload shape, configurable sender, malformed JSON and success schemas, key/permission errors, sender rejection, HTTP 429, provider failures, network errors, sanitized exceptions and absence of automatic retries/logging. Two tests exercise the real ten-second abort deadline while waiting for headers or consuming a stalled body. No emails are sent and no Resend credentials or database are needed for these tests. Run `pnpm test:run --project unit`.

`test/unit/email.test.ts` checks transport selection, including missing and empty development settings, strict configuration validation, sanitized events and provider failures. Runtime unit cases cover shared transport across requests, per-event registration for console and provider delivery, rejection observation and registration failure without detached I/O. Mounted HTTP tests exercise Nitro lifecycle and real sessions.

## HTTP coverage

`test/e2e/auth-server.test.ts` builds and starts Nitro against the explicitly allowlisted disposable database. The suite registers its own email fixture. The fixture plugin runs before the application's scanned startup plugin, so the initialized sender captures only intercepted provider fetch.

Credential tests cover server-side registration name validation, persisted name normalization, password bounds and whitespace, native credential hashing, generic duplicate registration, cookie attributes, expiry and sign-out. Successful credential sessions follow captured native verification links. The callback preserves the requested destination, including its query and fragment, and supplies an error code for an invalid link. Registration and verification create no session. Sign-in before verification returns 403.

The Node lifecycle test blocks the transport, receives signup/resend HTTP acknowledgements with provider work still pending, then releases and observes acceptance. It compares anonymous resend acknowledgements for pending, verified and unknown addresses. Recovery covers the SSR response for a reset link, password lengths rejected without consuming a valid link and expired or used callbacks. Provider rejection and a real ten-second timeout preserve generic recovery responses and allow subsequent verification. Unit transport tests cover the other error classifications.

Transaction coverage uses disposable PostgreSQL triggers scoped to individual fixture accounts. A failed reset keeps the old password, prior sessions and the same valid link. The retry replaces the password and revokes the target user's sessions while preserving an unrelated session. A failed registration commit leaves no user or email dispatch. On success, the email interceptor reads the committed user and credential through an independent connection when dispatch begins. The suite also interrupts a connection used by the runtime pool and reads a real session on the next request.

The mounted `/api/auth/get-session` and `/api/auth/update-user` tests cover guest denial, expired and revoked sessions, forged headers, the no-store session response and rejected writes. The profile test checks the normalized name in the session and database for two independent accounts, then replays the former cookie after signing one account out. The verification-policy regression uses a real unverified session created with a test-specific Better Auth configuration. A unit check covers lookup-error propagation in `requireSession(event)`.

For focused HTTP validation of session changes, run `pnpm test:run --project e2e test/e2e/auth-server.test.ts` using the disposable target below. Use the [hybrid rendering checks](#hybrid-rendering-checks) for production artifacts and browser behavior.

The separate development fixture boots real Nuxt without either provider setting. It registers an account, checks that sign-in is blocked before verification, then completes verification and password reset through the native links printed to the server's terminal. The e2e project runs files sequentially because development startup regenerates root `.nuxt` types while the production fixture compiles against them. Run the suite in a checkout without an active Nuxt development server so the fixture can acquire the project lock.

Native production rate limiting stays enabled. The POST helper honors its actual retry header once and fails if rejected again. Longer email-case deadlines allow that backoff; they do not relax assertions. Cold Windows builds retain the ten-minute setup allowance.

Full HTTP tests do not establish serverless lifetime, real inbox receipt, browser hydration or complete accessibility. See [deployment acceptance](deployment.md#background-tasks).

## Test target and commands

The current integration test setup deliberately remains Neon-specific. Its branch allowlist and connection workflow validate the reference provider; they are not requirements of the application's PostgreSQL contract. A provider replacement must adapt this setup before running the suite. Provider-neutral integration coverage remains future work.

`test/helpers/auth.ts` is the canonical allowlist for the branch label, exact pooled and direct endpoints and database path. Provision a separate disposable target, verify its Neon identity, and deliberately update that allowlist if it is replaced. The suites use the pooled URL for runtime and queries and the direct URL for transaction fixtures. Both connections verify TLS. Keep the tests pointed at the disposable target.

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

The separate Node e2e project uses `@nuxt/test-utils/e2e` to build and start a real Nitro server. An ephemeral secret and HTTPS canonical origin exercise secure cookie attributes. Tests create unique accounts through the mounted Better Auth endpoints, complete verification through captured links and replay issued cookies explicitly. Teardown removes fixture-owned triggers and records, and awaits closure of the test-owned pools.

## Migration validation

Use a verified empty disposable database, apply the committed migrations, inspect core tables/constraints/indexes and Kit history, then run migrate again and confirm it is a no-op. Do not reset a branch from a populated parent and call that an empty replay. 

For drift checks, use a disposable checkout: regenerate and format the auth schema as described in [database](database.md#auth-schema-and-generation), run `pnpm db:generate`, and inspect for unexpected schema or migration changes. Do not rewrite applied migrations or commit drift automatically. CI automation and browser coverage remain in [Phase 11](roadmap/roadmap.md#phase-11); real-provider/deployment acceptance belongs to [Phase 13](roadmap/roadmap.md#phase-13).
