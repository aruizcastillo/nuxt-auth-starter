import { betterAuth } from 'better-auth'
import { createAuthClient } from 'better-auth/vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { createAuth } from '../../server/auth/options'
import { createDatabase } from '../../server/database'
import { parseAuthConfig } from '../../server/auth/config'

afterEach(() => vi.restoreAllMocks())

describe('Better Auth method boundaries', () => {
  it.each([
    { credentials: true },
    { credentials: false },
    { credentials: undefined },
  ])('initializes and reads an anonymous session with credentials=$credentials', async ({ credentials }) => {
    const baseline = createAuth(parseAuthConfig({
      betterAuthSecret: 'boundary-test-secret-with-at-least-32-characters',
      betterAuthUrl: 'https://auth.example.test',
    }), createDatabase('postgresql://unused:unused@localhost/unused'))

    const { emailAndPassword: configuredCredentials, ...coreOptions } = baseline.options
    expect(configuredCredentials).toEqual({
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
    })

    // Model a derived project's direct edits to Better Auth options, without
    // introducing application feature flags or a second configuration API.
    const auth = betterAuth({
      ...coreOptions,
      ...(credentials === undefined ? {} : { emailAndPassword: { enabled: credentials } }),
    })
    expect(await auth.api.getSession({ headers: new Headers() })).toBeNull()
    expect(auth.options.session?.cookieCache?.enabled).toBe(false)
  })
})

describe('native browser session reads', () => {
  it.each([
    { outcome: 'network failure', status: undefined, retainsUser: true },
    { outcome: 'HTTP 403', status: 403, retainsUser: true },
    { outcome: 'HTTP 503', status: 503, retainsUser: true },
    { outcome: 'HTTP 401', status: 401, retainsUser: false },
    { outcome: 'guest response', status: null, retainsUser: false },
  ])('handles $outcome after an authenticated read', async ({ status, retainsUser }) => {
    const active = { user: { id: 'test-user' }, session: { id: 'test-session', userId: 'test-user' } }
    const fetchSession = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(active))
    if (status === undefined) {
      fetchSession.mockRejectedValueOnce(new TypeError('Connection lost'))
    }
    else {
      fetchSession.mockResolvedValueOnce(status === null
        ? Response.json(null)
        : Response.json({ message: 'Session read failed' }, { status }))
    }

    const client = createAuthClient({
      baseURL: 'https://auth.example.test',
      fetchOptions: { customFetchImpl: fetchSession, retry: 0 },
    })
    const scope = effectScope()
    try {
      const session = scope.run(() => client.useSession())
      if (!session) throw new Error('Session observer did not start')

      await session.value.refetch()
      expect(session.value.data).toEqual(active)
      await session.value.refetch()
      expect(session.value).toMatchObject({
        data: retainsUser ? active : null,
        isPending: false,
        isRefetching: false,
      })
      if (status === undefined) expect(session.value.error).toBeInstanceOf(TypeError)
      else if (status === null) expect(session.value.error).toBeNull()
      else expect(session.value.error).toMatchObject({ status })
      expect(fetchSession).toHaveBeenCalledTimes(2)
    }
    finally {
      scope.stop()
    }
  })
})

describe('native email configuration', () => {
  it('composes native callbacks with a provider-independent sender', async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    const auth = createAuth(parseAuthConfig({
      betterAuthSecret: 'boundary-test-secret-with-at-least-32-characters',
      betterAuthUrl: 'https://auth.example.test',
    }), createDatabase('postgresql://unused:unused@localhost/unused'), send)
    expect(auth.options).not.toHaveProperty('advanced.backgroundTasks')
    expect(auth.options.emailVerification).toMatchObject({
      sendOnSignUp: true, sendOnSignIn: false, autoSignInAfterVerification: false,
    })
    const user = { id: 'test-user', name: 'Test', email: 'test@example.test', emailVerified: false, createdAt: new Date(), updatedAt: new Date() }
    const url = 'https://auth.example.test/?token=private-token'
    await auth.options.emailVerification?.sendVerificationEmail?.({ user, url, token: 'private-token' })
    await auth.options.emailAndPassword?.sendResetPassword?.({ user, url, token: 'private-token' })
    expect(send.mock.calls).toEqual([
      [{ to: user.email, subject: 'Verify your email', text: `Verify your email: ${url}` }, 'verification'],
      [{ to: user.email, subject: 'Reset your password', text: `Reset your password: ${url}` }, 'password_reset'],
    ])
  })
})
