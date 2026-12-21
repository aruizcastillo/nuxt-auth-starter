import { and, eq } from 'drizzle-orm'
import { useRuntimeConfig } from 'nuxt/server'
import { createDatabase } from '../../server/database'
import { account, user } from '../../server/database/schema/auth'
import { assertTestDatabaseUrl } from '../helpers/auth'
import { installEmailProviderFixture } from './email-provider'

export default () => {
  installEmailProviderFixture(async (email) => {
    const { databaseUrl } = useRuntimeConfig()
    assertTestDatabaseUrl(databaseUrl, 'pooled')
    const observer = createDatabase(databaseUrl)
    try {
      const rows = await observer.select({ id: account.id }).from(account)
        .innerJoin(user, eq(user.id, account.userId))
        .where(and(eq(user.email, email), eq(account.providerId, 'credential')))
      return rows.length === 1
    }
    finally {
      await observer.$client.end()
    }
  })
}
