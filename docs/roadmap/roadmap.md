# Roadmap

This file describes remaining scope, dependencies and acceptance criteria. Current behavior lives in [authentication](../authentication.md), [database](../database.md), [testing](../testing.md) and [deployment](../deployment.md); setup lives in [README](../../README.md). Working instructions belong to [AGENTS.md](../../AGENTS.md).

## Scope and acceptance

- **Requirements:** Phases 4–14 cover the first version's email/password, verification, recovery, sessions and authorization, including mandatory security and quality outcomes. [Planned future work](#planned-future-work) and [planned maintenance](#planned-maintenance) are separate from first-version requirements and never gate production release.
- **Agreed decisions:** preserve [Better Auth ownership](../decisions/001-better-auth.md), [disabled cookie caching](../decisions/003-cookie-cache-disabled.md), [versioned migrations](../decisions/004-versioned-migrations.md), [HTTP-boundary background execution](../decisions/005-background-tasks.md), server-side authorization and the [safe-return policy](../authentication.md#session-aware-navigation). [ADR 002](../decisions/002-neon-http.md) governs database access until the driver change passes [Phase 7](#phase-7). [Phase 6.1](#phase-6-1) sets the route, rendering and UI session contracts. [Phase 10](#phase-10) builds on them for shell navigation and SEO. ADR 001's future linking policy applies only when the optional extension is implemented.
- **Technical proposals:** choices explicitly marked for evaluation remain open decisions. The [scope exclusions](#out-of-scope) apply throughout.

Validation follows [testing scope](../testing.md#validation-scope). Tests accompany implementation and Phase 11 completes coverage and CI. Phase 13 owns real Preview, provider and serverless acceptance. All applicable Preview gates precede production promotion, and production smoke checks gate release acceptance.

<a id="phase-4"></a>

## Phase 4 — Email/password and server authorization

The [credential baseline](../authentication.md) and [authorization and input contract](../authentication.md#custom-endpoint-authorization-and-input) define the starting point for Phase 5. [Phase 13](#phase-13) covers real email delivery and serverless acceptance.

<a id="phase-5"></a>

## Phase 5 — Client sessions and page access

Keep the same-origin Better Auth client, `auth` and `guest` navigation rules, allowlisted return destinations and access to verification and recovery with an existing session. See [session-aware navigation](../authentication.md#session-aware-navigation) and the [HTTP checks](../testing.md#http-coverage) for session validity and isolation.

<a id="phase-6"></a>

## Phase 6 — Authentication and account UI

### Goal

Use the native Better Auth session throughout the account UI and validate the existing localized forms.

### Preconditions

- Build on the existing credential, verification, recovery and display-name forms, shared Zod rules and localized field components. The [form tests](../testing.md#authentication-and-account-form-coverage) and [HTTP tests](../testing.md#http-coverage) establish which behaviors already have coverage.

<a id="phase-6-1"></a>

### 1. Define route architecture and consolidate session reads.

#### 6.1.1 Route architecture and rendering

| Route | Target behavior |
| --- | --- |
| Public pages, including `/` | Generate shared HTML and payloads at build time (SSG). |
| Pages in `(auth)` | Prerender `/sign-in`, `/register`, `/verify-email`, `/forgot-password` and `/reset-password` at their unprefixed URLs. Resolve session and link-specific UI in the browser. |
| `/app` and `/app/**` | Render a minimal, generic private home at `/app` and its private child pages with CSR. Direct loads and refreshes serve an entry document free of private data. |
| `/api/auth/**` and other API endpoints | Handle requests in Nitro. Better Auth validates sessions and each protected operation enforces its authorization rules on the server. |

- [x] Move `/account` to `/app/account`. Update navigation links, middleware and verification/recovery callbacks. Allow `/`, `/app` and `/app/account` in `safeRedirect()`, preserve valid query strings and fragments, and fall back to `/app` for missing or unsafe destinations.
- [x] Keep `no_prefix` and one static document per page URL. Preserve browser language detection, saved locale preferences and the configured fallback for unsupported languages.

#### 6.1.2 Native session and navigation guards

- [x] Use Better Auth's native reactive browser session as the sole auth state for guards, account fields, menu and editor. Remove SSR session queries, the navigation boolean in `useNavigationSession`, `GET /api/account`, `useCurrentAccount` and their cache invalidations and synchronization watchers. Retain `requireSession(event)` for protected server resources. Avoid a Pinia session mirror, custom auth proxy or replacement profile endpoint.
- [x] Defer session-dependent navigation until the browser resolves identity. Show a pending state before mounting private content, offer retry on lookup failure and redirect a confirmed guest to sign-in with a safe return. Redirect signed-in visitors away from sign-in and registration. Keep verification and recovery links usable with an active session.

#### 6.1.3 Production build, browser and session isolation checks

- [x] Verify language choices survive navigation between SSG and CSR and a reload, with consistent hydration and document language.
- [x] Inspect production output for all public and auth pages. Generation must succeed without session lookups or visitor cookies. Keep identity, tokens and visitor preferences out of shared artifacts. Test direct entry to `/app` and `/app/account`, safe sign-in returns, verification and reset links, and authoritative API denial with guest, expired and revoked sessions.

See the [hybrid rendering checks](../testing.md#hybrid-rendering-checks) for the local production acceptance matrix.

<a id="phase-6-2"></a>

### 2. Preserve profile and sign-out behavior.

- [x] Keep the sidebar, mobile navigation, presentational `UserMenu` and name-only `updateUser` form with its server-side allowlist. After a successful save, reflect the native session's name in both menu and editor. Retry a failed read without resubmitting a confirmed write.
- [x] Keep native sign-out, duplicate-submit protection and recovery from a lost response. Confirm an uncertain result through Better Auth before reporting success. On confirmed loss or identity change, discard the previous user's draft and ignore late responses, including on focus or cross-tab changes.
- [x] Adapt the existing menu, profile and HTTP tests as the duplicate read is removed. Retain guest denial, independent users, rejected writes and replay of expired or revoked cookies against native session and profile operations. Retire assertions specific to the deleted projection and personalized account HTML.

### 3. Complete form, locale and accessibility acceptance.

- [x] Reuse existing coverage and add tests only for missing cases. Fix issues uncovered by these checks and use the existing local browser validation procedure. The permanent browser test infrastructure is part of [Phase 11](#phase-11).
- [x] Check the existing forms against shared rules and authoritative endpoint validation, including password bounds and whitespace, name normalization and client-only password confirmation. Cover missing cases where invalid input bypasses the UI.
- [x] Verify localized pending, success and retry states for invalid credentials, unverified accounts, invalid or expired links, network failures, rate limits and uncertain email delivery. Keep drafts on recoverable errors, block duplicate mutations and keep passwords out of URLs and cleared after success.
- [x] Verify both configured locales on direct entry and after a language change, including translated errors with intact field values. Check labels, inline errors, announced status, first-invalid-field focus, keyboard submission, menu focus return, autofill and narrow viewports.

### Acceptance

- [x] Update [authentication](../authentication.md) and [testing](../testing.md) with the implemented session, profile and sign-out behavior.

<a id="phase-7"></a>

## Phase 7 — PostgreSQL driver migration and transaction validation

- [ ] After Phase 6 form acceptance, replace Neon HTTP with the TCP driver bundled at `drizzle-orm/postgres` behind the existing server database entry point. Keep Neon, typed relations, schema, migrations and the [environment contract](../../README.md#environment-configuration). Verify the server certificate and hostname for both the pooled runtime and direct migration connections (`verify-full`).
- [ ] Lazily reuse Drizzle's bounded pool (`db.$client`) per Nitro instance. Set connection and acquisition timeouts and a positive `idleTimeoutMillis`. Use the driver's recovery and shutdown APIs. Verify the next request succeeds after a failed `BEGIN` or lost connection. Keep the email callback request-scoped and prerendering and auth schema generation offline.
- [ ] Enable transactions in Better Auth's existing PostgreSQL Relations v2 adapter and test the native reset endpoint on the guarded disposable database. Force the password write to fail and verify that the old password, prior sessions and reset link still work. Retry with that link and verify that success consumes it, changes the password and revokes prior sessions.
- [ ] Cover registration with the HTTP fixtures, including dispatch of email after commit and suppression on rollback. Verify CLI and test teardown releases any opened connections, Kit can migrate through the direct URL, and schema generation produces no drift. Run lint, typecheck, the full suite and a separate production build.
- [ ] On acceptance, supersede ADR 002 and align the repository instructions, setup guide and affected topic documents with the verified driver and transaction guarantees. [Phase 13](#phase-13) owns attaching the native pool with Vercel's `attachDatabasePool` and verifying its deployed lifecycle.

<a id="phase-8"></a>

## Phase 8 — Nuxt, Nitro and i18n upgrades and Nitro 3 evaluation

### Goal

Establish an updated, secure framework baseline and prepare the starter for Nuxt 5 and Nitro 3 while preserving the Phase 6.1 route and session contracts.

### Preconditions

- Phase 6 session and UI checks and Phase 7 PostgreSQL transaction checks pass on the current baseline. Review the framework upgrade separately so regressions can be attributed to it.

### 1. Update framework dependencies.

- [ ] Review the planned Nuxt 4.7.1, Nitro 2.14 and `@nuxtjs/i18n` 10.7.0 targets against upstream fixes and module support at implementation time. Adopt compatible stable releases on the Nuxt 4 / Nitro 2 line.
- [ ] Review upstream security fixes, breaking changes and deprecated APIs.
- [ ] Verify Better Auth, the Drizzle adapter, i18n and Nuxt Test Utils against the updated runtime.

### 2. Evaluate Nitro 3 and Nuxt 5 compatibility.

- [ ] Evaluate Nitro 3 integration with Nuxt 4.7 in an isolated branch.
- [ ] Test `nitroLegacy: false` and `future.compatibilityVersion: 5` independently and together.
- [ ] Review server imports, runtime configuration, plugin APIs, request handling and module compatibility.
- [ ] Adapt application code where changes remain compatible with the stable framework baseline.
- [ ] Identify remaining migration blockers and document the requirements for adopting stable Nuxt 5 and Nitro 3.
- [ ] Keep experimental runtime adoption outside the mandatory first-version scope.

### 3. Review deployment and runtime compatibility.

- [ ] Verify automatic Node.js 24 runtime selection on Vercel and remove the explicit runtime override if redundant.
- [ ] Evaluate Nitro 3's native `waitUntil` integration on Vercel and its implications for the existing email background execution boundary.
- [ ] Remove compatibility workarounds that are no longer required by the adopted runtime.
- [ ] Preserve ADR 005 and the background-task acceptance requirements in Phase 13.

### 4. Validate and document the upgraded baseline.

- [ ] Run lint, typecheck, existing automated tests and production compilation.
- [ ] Verify public and auth SSG output and hydration, private CSR navigation, native browser session transitions, Nitro auth and email delivery. Recheck locale detection and persistence on direct entry.
- [ ] Preserve the authentication, database, authorization and email delivery contracts. Recheck pool reuse, shutdown and the Phase 7 rollback cases on the upgraded Nitro runtime.
- [ ] Update affected documentation, recording the adopted runtime, compatibility decisions and remaining migration limitations.

<a id="phase-9"></a>

## Phase 9 — Language selector, localized authentication emails and registration lifecycle

### Preconditions

- Phase 8 establishes the Nuxt, Nitro and Nuxt i18n versions used here. Verify how the adopted module resolves the request locale and translates messages on the server before connecting it to the email callbacks.

### 1. Add the language selector.

- [ ] Offer the configured locales by name and use Nuxt i18n to change the active language. Verify that the choice persists across navigation and reload at the same unprefixed URL, following the [locale selection rules](../i18n.md#locale-selection).

### 2. Handle registration and localize authentication emails.

- [ ] Preserve Better Auth's native email/password registration flow and mandatory email verification.
- [ ] Handle registration attempts according to the existing account state:
  - New email: create the account and send the verification email.
  - Existing unverified email: resend the verification email.
  - Existing verified email: send an account-exists notification with links to sign in and recover the password.
- [ ] Use Better Auth's native `onExistingUserSignUp` callback and supported verification mechanisms.
- [ ] Preserve existing user data, credentials and verification status. Repeated registration must not overwrite credentials, create duplicate accounts or automatically authenticate the user.
- [ ] Return equivalent public responses regardless of account existence or verification status.
- [ ] Send every authentication email in the language selected by the user at the time of the request. Apply this to verification, verification resends, password recovery and account-exists notifications. Use server-side Nuxt i18n with the [existing locale selection](../i18n.md#locale-selection) and configured fallback as the sole source of truth. Keep the language request-scoped.
- [ ] Keep email subjects and bodies in a dedicated namespace in the existing locale files. Resolve translations before handing the rendered message to the existing email delivery and [background execution](../decisions/005-background-tasks.md) integration. Use the existing Nuxt i18n dependency and message resources.
- [ ] Cover all three registration scenarios and email-delivery failures with HTTP tests. Check that authentication emails follow the selected locale, including after a language change, and use the configured fallback when needed.

### Cross-flow acceptance

- [ ] Update [i18n](../i18n.md), [authentication](../authentication.md) and [testing](../testing.md) with the implemented language selection, localized emails and repeated-registration behavior.
- [ ] Relevant form, runtime and HTTP checks cover registration → fixture verification → credential sign-in → profile edit → sign-out, and recovery → new-password sign-in with prior sessions revoked.

<a id="phase-10"></a>

## Phase 10 — Reusable application shell, navigation and SEO

### Goal

Make the shell easy to reuse and the public site discoverable.

### Preconditions

- [Phase 6.1](#phase-6-1) establishes the routes, rendering and native session flow. Phase 8 verifies them on the upgraded framework. Phase 9 supplies the language selector used across layouts.

### 1. Reuse the application layout and navigation.

- [ ] Compose private navigation with the existing layout, sidebar and user menu. Let a derived project adapt the links while sharing the account and sign-out actions. Keep public navigation independent of private data.
- [ ] Verify keyboard and mobile navigation, active links, focus return and sidebar preferences in both locales. Check that the selected language carries across the public and private layouts.

### 2. Finish public SEO.

- [ ] Check the public pages' generated titles, descriptions and canonical URLs. Under `no_prefix`, verify one canonical URL per page and prerender its metadata in the build locale. After a language change, check the document language and localized metadata at that same URL.
- [ ] Include only indexable public URLs in the sitemap. Keep auth pages and the private area out of search results and check that recovery links and user data never appear in metadata.

<a id="phase-11"></a>

## Phase 11 — Tests and CI gates

### Goal

Close remaining coverage gaps, add browser tests, automate migration reproducibility and make meaningful checks mandatory in CI.

### Preconditions

- Existing test projects, ignored `.env.test`, target guard, fixtures and real HTTP coverage are documented in [testing](../testing.md).
- Phases 4–10 establish the auth flows and public/private rendering contracts. Browser tooling and remaining coverage gaps are pending here.

### 1. Close unit, runtime and integration coverage gaps.

- [ ] Inventory actual coverage against Phases 4–10 and add missing cases, reusing existing projects and email-provider fixtures. Cover settings/validation/redirect boundaries, credential failures, session errors, verification/reset policy, ownership and profile updates.
- [ ] Exercise real handlers, migrated data and independent users/cookies where authority depends on them. Verify rejection of forged identity/selector input, isolation of native session responses across independent cookies and protection against cross-user writes.
- [ ] Coverage uses the real authorization/session boundaries without production test bypasses or sensitive snapshots/artifacts. Provider fixtures remain distinct from Phase 13's real-provider acceptance.

### 2. Add real browser coverage.

- [ ] Add compatible Playwright tooling with one supported Nuxt integration, the planned `test:browser` command and `test/browser/` cases. Happy-dom does not establish browser hydration or accessibility.
- [ ] Run against a production-built server with isolated settings and reliable startup/teardown. Cover protected direct loads/refresh, sign-in/safe redirects, sign-out/back, cross-tab expiry/revocation and recovery links with an existing session.
- [ ] Verify hydration of public and auth SSG pages and private CSR startup. Fail on hydration errors, private data in initial HTML or payloads, and stale account content across users. Test browser language detection and saved locale choices on first visit, navigation and reload. Cover forms, labels, invalid-field focus and keyboard submission in each configured locale.
- [ ] Keep browser traces and failure artifacts free of credentials/tokens and apply short retention.

### 3. Automate empty-database migration and drift checks.

- [ ] Apply committed migrations to an actually empty isolated target, verify required schema/history/constraints and confirm a second migrate is a no-op. Run auth integration coverage against the migrated result.
- [ ] Automate the [documented drift procedure](../testing.md#migration-validation) in a disposable checkout, including auth-schema regeneration. Fail on unexpected schema/migration changes; never rewrite applied migrations or commit drift automatically.
- [ ] Explicitly verify target identity before migration/cleanup. Provision per-run targets or serialize dedicated-target jobs; scope provisioning credentials to test infrastructure and dispose only of resources created for that run.

### 4. Establish required CI and deployment gates.

- [ ] Add repository-host CI using the supported Node/pnpm setup and frozen lockfile installation, preserving package-manager trust/build settings.
- [ ] Require relevant lint, typecheck, actual unit/runtime/HTTP/browser tests and production compilation evidence. Order migrations before database tests and the appropriate build before browser tests; avoid redundant builds where artifacts/evidence can be reused.
- [ ] Fail on missing required suites, zero tests, silent skips, drift and command failures. Prove representative test/type failures block the expected checks, then remove deliberate failures.
- [ ] Configure required merge/deployment checks. Keep untrusted contribution checks secret-free and protected integration credentials inaccessible to unreviewed code.
- [ ] `docs/testing.md` describes the final commands, infrastructure prerequisites and manual acceptance boundaries.

<a id="phase-12"></a>

## Phase 12 — Security and operational readiness

### Goal

Close security gaps, select a justified serverless abuse-control strategy and prepare operational procedures. All security outcomes are mandatory; checks requiring the deployed delivery path are accepted in Phase 13.

### Preconditions

- Phases 4–11 provide the implemented flows and automated coverage under review. Real-host acceptance follows in Phase 13.

### 1. Enforce origin, cookie, CSRF and redirect protections.

- [ ] Restrict trusted origins to controlled canonical hosts, without reflecting arbitrary host/forwarded headers or trusting all Vercel projects.
- [ ] Preserve Better Auth origin/CSRF checks and verify allowed/foreign/missing-origin and relevant Fetch Metadata behavior against supported rules. Keep appropriate Secure/HttpOnly/SameSite and host/path scope; no speculative cross-subdomain relaxation.
- [ ] Cover redirect attacks and verification/recovery link integrity. Phase 13 confirms cookies and link behavior over real HTTPS.

### 2. Evaluate and verify serverless authentication rate limiting.

- [ ] Choose and document an effective strategy for sign-in, sign-up, resend and reset across multiple Vercel instances. Per-process counters alone do not meet this requirement.
- [ ] **Decision to review:** evaluate Better Auth's supported storage and applicable hosting controls for concurrency correctness, failure behavior, latency, operating cost and maintenance. Database storage on Neon is a candidate, not a preselected requirement; additional infrastructure remains subject to the scope exclusions.
- [ ] Verify actual rule matching, trustworthy proxy/IP identity, IPv4/IPv6 and shared-IP behavior. Caller-controlled forwarded headers must not enable bypass.
- [ ] Prove concurrent attempts are counted correctly across independent instances, excessive requests receive 429/retry guidance, windows expire, and storage/control failures have understood behavior. Document expected growth/maintenance for the chosen approach.
- [ ] If the choice changes auth schema, generate/review a new versioned migration through the existing workflow. A rate-limit table/migration is conditional on that choice, not a prerequisite by itself. Phase 13 verifies enforcement through deployed function requests; unresolved enforcement failures block production.

### 3. Prevent enumeration and stale-session access.

- [ ] Review known/unknown email outcomes for registration, sign-in, resend and recovery, including public status/body and gross timing differences. Provider delivery latency must not expose account existence; do not promise identical network timing.
- [ ] Preserve native credential verification without adding a global resource verification gate or bypassing verification in recovery flows.
- [ ] Preserve authoritative sign-out, expiry and reset revocation with cookie caching disabled. Add regression coverage for discovered gaps rather than replacing repeatable checks with a manual audit.
- [ ] Verify that repeated registration, verification resends and account-exists notifications are subject to effective abuse controls, preventing email flooding and account enumeration.
- [ ] Evaluate and mitigate account pre-hijacking risks associated with credentials established before email verification, including repeated registration and recovery flows.

### 4. Prevent personalized data leakage through caching.

- [ ] Generate each auth page from its clean URL. Keep token-bearing verification and recovery requests out of shared caches and issued links out of generated HTML and payloads. Enforce private, no-store behavior on auth API responses, token-bearing pages and personalized responses, including redirects and errors.
- [ ] Preserve public static-asset caching and post-sign-out removal of stale account content. Phase 13 verifies sequential user A → guest → user B requests through the actual deployed cache path.

### 5. Protect secrets and sensitive data in responses, links and logs.

- [ ] Keep intended minimal user projections and Better Auth's supported client contract; never serialize raw credential/account records. Redact cookies, authorization, database URLs, passwords, provider keys and token-bearing bodies/queries from errors and logs.
- [ ] Use safe event/error identifiers for diagnostics. Keep credential-bearing verification/reset links out of referrers with `Referrer-Policy: no-referrer` on those screens and avoid unnecessary third-party requests there.
- [ ] Review test artifacts and reporting paths as well as application output. Phase 13 confirms sanitized failures in deployed/provider logs with controlled data.

### 6. Prepare the operational runbook.

- [ ] Document ownership, safe storage, rotation and verification for auth, database and email secrets in `docs/deployment.md`, without secret values. Verify supported auth-secret rotation and effects on sessions and verification/recovery links; require reauthentication or fresh links where necessary.
- [ ] Describe database restore-to-new-target/cutover, schema/history/user/session checks and responsible roles. Phase 13 records actual provider retention/recovery capabilities; a full recovery rehearsal remains out of scope.
- [ ] Define failed migration/deployment handling: stop rollout, identify the compatible application/schema pair, preserve history, prefer forward correction and roll back code only when schema-compatible. No automatic destructive reverse SQL.
- [ ] Include email outages, safe diagnostic IDs, resend/recovery guidance and credential compromise response, using existing operational facilities; the deployment owner reviews the runbook.

<a id="phase-13"></a>

## Phase 13 — Vercel and Neon deployment

### Goal

Own real-infrastructure acceptance: isolated Preview, external providers, release sequencing, serverless behavior and production smoke checks.

### Preconditions and gates

- A controlled Preview may be prepared earlier as its features/controls become available; it does not require Phase 12's deployed acceptance to have passed already.
- Final Preview acceptance requires Phases 4–12 implementation, automated gates and runbook preparation. Production promotion requires all applicable Preview/provider/security checks below, including previously deferred email lifecycle acceptance.
- Obtain controlled Vercel/Neon targets, domain/DNS access, authorized Resend sender and test mailboxes/accounts. Verify current platform support for the repository's runtime/tooling at deployment time.

### 1. Configure isolated environments.

- [ ] Deploy a Nuxt production server build on Vercel that serves prerendered pages, the private CSR entry and live Nitro APIs. Confirm build/runtime settings and frozen installation match the repository.
- [ ] Configure private values from the [README contract](../../README.md#environment-configuration), scoped separately to Development, Preview and Production. Verify correct build/function values without printing secrets.
- [ ] Isolate databases, auth secrets and provider credentials/settings as appropriate. Previews never use production user data; concurrent previews need separate targets or deliberate serialization.
- [ ] Use least-privilege runtime credentials and separate direct migration credentials. Keep elevated migration access out of ordinary functions and align compute/database regions where practical.

### 2. Configure real domains and email delivery.

- [ ] Establish controlled Preview/production HTTPS origins and safe application return destinations for verification and recovery links.
- [ ] Verify the Resend sender/domain and controlled recipient access. Real verification/recovery links must target the correct environment and remain usable through authorized Preview deployment protection without weakening app checks.

### 3. Gate dependent releases on reviewed migrations.

- [ ] Establish a trusted serialized release job or operator procedure that verifies target/review/CI evidence and applies committed migrations before dependent code receives traffic.
- [ ] No schema generation, `push` or migrations during build, requests or cold starts. Preview target creation/migration precedes dependent Preview traffic; production deployment cannot race ahead of its migration gate.
- [ ] Check compatibility with the running application, prefer additive changes and stop rollout on migration failure. Follow the runbook; do not blindly retry or rewrite history.
- [ ] Record release/migration/target identifiers without secrets and confirm no pending migration for the deployed commit.

### 4. Accept the controlled Preview and real providers.

- [ ] Verify the Node.js runtime and Fluid Compute settings. Review `attachDatabasePool` for the deployed preset and integrate pool lifecycle handling at the Vercel boundary. Exercise concurrent requests, an idle interval and a subsequent request to confirm connection reuse, idle release and recovery within the Neon connection budget. See [Vercel's pool guidance](https://vercel.com/kb/guide/connection-pooling-with-functions).
- [ ] On the tested commit, complete registration → real verification → sign-in → account refresh/edit → sign-out, and recovery → new sign-in with all prior sessions revoked.
- [ ] Introduce and verify any required localized HTTP-boundary serverless bridge, then confirm real Resend receipt, correct usable links and background completion after HTTP response and sanitized rejection/failure reporting, as specified in [background-task acceptance](../deployment.md#background-tasks). Verify function budget/serverless lifetime limits; `waitUntil` does not promise durable delivery.
- [ ] Verify deployed origins/CSRF, HTTPS cookies, safe redirects, anonymous/cross-user denial, credential verification and rate limiting across function requests with trustworthy IP handling.
- [ ] Request the same public and auth URLs as user A, a guest and user B through the deployed cache. Verify shared HTML and payloads contain no identity or tokens, sensitive responses and errors carry private headers, and private direct entries and refreshes resolve the correct session. Exercise both locales and keyboard/mobile navigation.
- [ ] Request real verification and recovery links through Vercel Preview. Check `Cache-Control: private, no-store` on token-bearing responses and `Referrer-Policy: no-referrer` on the destination screens, including when Vercel serves prerendered HTML.
- [ ] Inspect deployed configuration/database/email error paths for actionable sanitized records, keeping tokens, credentials and sensitive data out of provider/application logs and test artifacts.

### 5. Promote production and run environment-specific smoke checks.

- [ ] Release the exact passing commit only after migration and Preview/CI gates succeed. Reconfirm production origins, credentials and email links rather than implicitly inheriting Preview settings.
- [ ] Verify public home, protected direct load/refresh, profile edit and sign-out with controlled production data; complete real verification/recovery and credential sign-in on the production domain.
- [ ] Check public and auth hydration, private session startup, locale persistence on mobile, secure cookies and private response headers. Remove only owned disposable test data; follow the compatible rollback/forward-fix runbook on required failures.

### 6. Confirm operational readiness against the actual deployment.

- [ ] Confirm recovery retention/cutover capabilities, operational owners and access to provider consoles for the chosen environment. Record environment-specific operational details in deployment documentation, separate from reusable setup examples and without secrets.
- [ ] Locate the last compatible application release and migration records. Confirm rotation/outage procedures and the distinction between application rollback and database restore are usable by the deployment owner.
- [ ] Associate passing automated and Preview/production acceptance evidence with the released commit, including migrations, environment isolation, provider delivery and serverless/security outcomes. Unresolved required failures block release acceptance.

<a id="phase-14"></a>

## Phase 14 — Documentation and reusable-starter cleanup

### Goal

Make setup reproducible from a clean clone, finish canonical documentation and remove obsolete starter content without repeating prior acceptance unnecessarily.

### Preconditions

- Phases 4–13 have implementation and acceptance evidence; this phase closes remaining documentation/cleanup gaps.

### 1. Finish the setup and topic documentation.

- [ ] Verify README's clean clone → frozen install → configure → migrate → run → validate path, including prerequisites and first verified sign-in to `/app` and navigation to `/app/account`. README, environment examples, scripts, CI and deployment instructions agree and distinguish consuming migrations from changing schema.
- [ ] Keep variable definitions/setup in README, current auth/database/testing/deployment behavior in topic documents and durable rationale in ADRs. Document the agreed verification, reset/session, display-name-only and provider boundaries without duplicating them across documents; keep optional future work separate from implemented functionality.
- [ ] Cover email setup, safe verification/recovery links, the chosen rate-limit strategy and deployment/operations procedures actually implemented. Troubleshooting must not recommend weakening security, production `push` or manual verification flags.
- [ ] Documentation links and API/CLI examples match the final repository, with no obsolete implementation notes or completed work presented as pending.

### 2. Clean reusable starter content.

- [ ] Replace obsolete homepage/header examples and placeholder branding with neutral localized starter guidance and working navigation. Review title/description/logo/favicon/footer without rebuilding the design system or moving tool-owned files.
- [ ] Remove hardcoded deployment domains from sitemap/robots or use the implemented origin configuration. Verify the Phase 10 sitemap against the release routes.
- [ ] Remove obsolete probes, route shells, stale examples and demonstrated unused code while retaining intentional components. Check tracked app/docs/config for secrets, private addresses, obsolete variables and deployment-specific values; use placeholders or separate operational notes where appropriate.

### 3. Verify reproducibility from a clean clone.

- [ ] In a disposable clean checkout without inherited environment/generated files, follow the documented supported setup and apply committed migrations to an empty isolated target. Prove first sign-in, account editing, recovery and sign-out without manual database changes.
- [ ] Documented validation discovers real tests and produces the required migration, browser and compilation evidence from the clean checkout, reusing applicable evidence from Phases 11 and 13.
- [ ] Confirm the documented deployment path is reproducible from a clean checkout. This can be the same clean checkout used for Phase 13 Preview acceptance; repeat a deployment/provider check only if missing evidence or subsequent changes require it.
- [ ] Verify secret/generated files remain ignored, setup leaves no unexplained tracked changes and only owned disposable validation resources are cleaned up.

## Dependency chain

Foundation and server authorization contract (Phases 1–4) → client sessions/page access (5) → routes and account UI (6) → PostgreSQL driver migration and transaction validation (7) → Nuxt, Nitro and i18n upgrades and Nitro 3 evaluation (8) → language selector, localized emails and registration lifecycle (9) → reusable shell, navigation and SEO (10) → coverage/CI (11) → security controls/runbook (12) → final Preview acceptance and production release (13) → reproducibility/cleanup (14).

Preview provisioning/provider acceptance may begin before Phase 12 is complete. Phase 12 prepares controls/runbooks; Phase 13 accepts them in the deployed environment. Phase 14 may share Phase 13's clean-checkout deployment evidence.

## Definition of done

- [ ] Email/password, verification, recovery and sign-out meet the contracts in Phases 4 and 6. Phase 7 verifies transaction behavior, Phase 9 verifies registration and localized emails, and Phase 13 confirms real email delivery and deployment.
- [ ] Protected APIs enforce validated sessions and ownership independently of page middleware; reset/sign-out/expiry revoke access authoritatively.
- [ ] The Phase 6.1 route matrix passes build, browser and deployment checks for SSG hydration, private CSR, safe returns and cross-user/cache isolation. Saved locale choices survive navigation and reload on unprefixed URLs.
- [ ] Forms are validated, localized, accessible and handle expected failures.
- [ ] Committed migrations reproduce an empty database without drift; dependent releases follow controlled migration ordering.
- [ ] Required lint, typecheck, meaningful tests/browser checks and production compilation evidence pass in CI.
- [ ] Serverless security/abuse controls, real delivery and operational procedures are verified for the actual Vercel/Neon deployment.
- [ ] Clean-clone setup and documented deployment are reproducible, with no unfinished acceptance hidden by cleanup.

## Planned future work

### Optional theme preferences

System theme detection and persistence of a user-selected theme are deferred beyond the first-version release criteria.

### Optional Google OAuth and account linking

This planned extension is outside the mandatory scope of the first version. It does not block Phases 4–14, their Definition of done or publication. No Google-specific module, runtime settings, UI or integration tests are currently included; implementation and real validation remain future work.

- Compose Google through native Better Auth `socialProviders`, preserving the existing identity/session/authorization boundaries without an architecture redesign, provider registry or mirrored auth state. Keep settings/validation in the owning integration, require both private credentials only when configured, and request only normal identity scopes, without offline access or unrelated permissions.
- Preserve native account linking for trustworthy identities with Better Auth's verification/trust safeguards ([ADR 001](../decisions/001-better-auth.md)). Authentication methods remain accounts, not provider fields on users. Evaluate provider email guarantees independently of credential verification; absent/unverified claims and unsafe same-email collisions must not grant unintended access or change the global session requirement.
- Preserve origin/CSRF, OAuth state, cookies, callback integrity and safe return destinations. Review secret rotation, encrypted provider tokens and reauthentication/relinking consequences when introducing the integration.
- Add provider-boundary tests for configuration, accepted/rejected linking, cancellation and failure paths when implementing it. Verify credentials + Google, credentials-only and Google-only compositions through native options, adapting UI and unused email callbacks deliberately.
- Before accepting the extension, validate controlled Preview and production HTTPS origins, exact `/api/auth/callback/google` console registrations, consent/test-user settings, real sign-in/cancellation and linking/collision behavior. Mocks do not establish real provider acceptance; these are extension-specific gates, separate from first-version release acceptance.

## Planned maintenance

- [ ] Migrate to Nuxt 5 / Nitro 3 once Nuxt 5 is stable and dependency/deployment compatibility is verified; see [Build performance on Windows](../../README.md#build-performance-on-windows).
- [ ] Update the email startup plugin for the target Nitro plugin API. Preserve one-time initialization, prerender behavior and runtime configuration validation. Keep HTTP handlers on the portable `nuxt/server` APIs. See the [Nuxt upgrade guide](https://nuxt.com/docs/5.x/getting-started/upgrade#migration-to-nitro-v3).
- [ ] Verify the chosen versions of i18n and Nuxt Test Utils in development and with the built server. The current i18n integration imports Nitro 2 and h3 v1 APIs, so verify its behavior with the chosen module version or Nuxt's module compatibility layer. Run the [HTTP suite](../testing.md#http-coverage) for the mounted Better Auth and Drizzle/Neon boundaries. Verify [locale selection](../i18n.md#locale-selection) and hydration in a browser.
- [ ] Recheck the generated Vercel function runtime and background execution using the [Preview lifecycle test](../deployment.md#background-tasks). Preserve the [ADR 005](../decisions/005-background-tasks.md) guarantees and review the semantics of any cache, header or redirect route rules in use when migrating.

## Out of scope

The following capabilities and operational activities are excluded from the starter's current scope and are not committed future work.

**Capabilities**

- Organizations, multi-tenancy, invitations, roles and permission-management frameworks.
- Billing, subscriptions, dashboards and application-specific CRUD.
- Superneat is a derived modular monolith with one shared session and shell. Module routes and landings, discovery, activation, favorites and per-user module preferences belong to that product. Cross-application SSO and a module registry are outside starter scope.
- MFA, passkeys, additional OAuth providers and advanced account-management UI.
- Redis, queues, caching infrastructure, uploads and realtime features without a concrete need.
- A custom email-template platform, analytics suite or elaborate design system.

**Operational activities**

- A full database-recovery rehearsal.
