import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2'
import { maxPasswordLength, minPasswordLength } from '../../shared/validation/auth'
import { displayNameSchema, profileSchema } from '../../shared/validation/profile'
import type { Database } from '../database'
import { authTables } from '../database/schema'
import type { parseAuthConfig } from './config'
import type { SendEmail } from '../email'

// Pure Better Auth factory.
// Environment loading and database creation stay outside this function, making the auth configuration reusable from Nuxt runtime, tooling and tests.
export function createAuth(settings: ReturnType<typeof parseAuthConfig>, database: Database, sendEmail?: SendEmail) {
  return betterAuth({
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema: authTables,
      transaction: false,
    }),
    baseURL: settings.betterAuthUrl,
    secret: settings.betterAuthSecret,
    basePath: '/api/auth',
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-up/email') {
          const name = displayNameSchema.safeParse(ctx.body?.name)
          if (!name.success) {
            throw new APIError('BAD_REQUEST', {
              code: 'INVALID_REGISTRATION_NAME',
              message: 'Invalid registration name',
            })
          }
          return { context: { body: { ...ctx.body, name: name.data } } }
        }

        if (ctx.path !== '/update-user') return

        const profile = profileSchema.safeParse(ctx.body)
        if (!profile.success) {
          throw new APIError('BAD_REQUEST', {
            code: 'INVALID_PROFILE_UPDATE',
            message: 'Invalid profile update',
          })
        }
        return { context: { body: profile.data } }
      }),
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength,
      maxPasswordLength,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      ...(sendEmail && {
        sendResetPassword: async ({ user, url }) => {
          await sendEmail({ to: user.email, subject: 'Reset your password', text: `Reset your password: ${url}` }, 'password_reset')
        },
      }),
    },
    ...(sendEmail && {
      emailVerification: {
        sendOnSignUp: true,
        sendOnSignIn: false,
        autoSignInAfterVerification: false,
        sendVerificationEmail: async ({ user, url }) => {
          await sendEmail({ to: user.email, subject: 'Verify your email', text: `Verify your email: ${url}` }, 'verification')
        },
      },
    }),
    // Cookie caching is explicitly disabled so session reads use the database.
    session: { cookieCache: { enabled: false } },
  })
}
