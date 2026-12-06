import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { createDatabase, type Database } from '../../server/database'
import { account, session, user, verification } from '../../server/database/schema/auth'
import { parseDatabaseConfig } from '../../server/database/config'

// Explicitly allow only the disposable branch verified through Neon metadata.
// Re-provisioning this branch requires reviewing the new endpoint here.
export function testDatabase() {
  const { databaseUrl } = parseDatabaseConfig({ databaseUrl: process.env.NUXT_DATABASE_URL })
  const { databaseUrl: directUrl } = parseDatabaseConfig({ databaseUrl: process.env.DATABASE_URL_UNPOOLED })
  assertTestDatabaseUrl(databaseUrl, 'pooled')
  assertTestDatabaseUrl(directUrl, 'direct')
  return { databaseUrl, directUrl, db: createDatabase(databaseUrl) }
}

export function assertTestDatabaseUrl(databaseUrl: string, endpoint: 'pooled' | 'direct') {
  const url = new URL(databaseUrl)
  const hostname = endpoint === 'pooled'
    ? 'ep-rough-resonance-zadpdt75-pooler.c-2.eu-west-2.aws.neon.tech'
    : 'ep-rough-resonance-zadpdt75.c-2.eu-west-2.aws.neon.tech'
  if (process.env.NEON_BRANCH !== 'test' || url.hostname !== hostname
    || (url.port && url.port !== '5432') || url.searchParams.has('host')
    || url.pathname !== '/nuxt_auth_starter_db') {
    throw new Error('Supply the verified test target explicitly; development/production targets are forbidden')
  }
}

export function authFixtures(db: Database) {
  const emails: string[] = []
  return {
    credentials() {
      const email = `auth-test-${randomUUID()}@example.test`
      emails.push(email)
      return { name: 'Auth integration test', email, password: randomUUID() }
    },
    async close() {
      try {
        if (!emails.length) return
        const rows = await db.select({ id: user.id }).from(user).where(inArray(user.email, emails))
        for (const row of rows) {
          await db.delete(verification).where(eq(verification.value, row.id))
          await db.delete(session).where(eq(session.userId, row.id))
          await db.delete(account).where(eq(account.userId, row.id))
          await db.delete(user).where(eq(user.id, row.id))
        }
      }
      finally {
        await db.$client.end()
      }
    },
  }
}
