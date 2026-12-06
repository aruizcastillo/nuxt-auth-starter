import { defineEventHandler, useRuntimeConfig } from 'nuxt/server'
import { sql } from 'drizzle-orm'
import { useRuntimeDatabase } from '../../server/database/runtime'
import { assertTestDatabaseUrl } from '../helpers/auth'

export default defineEventHandler(async () => {
  assertTestDatabaseUrl(useRuntimeConfig().databaseUrl, 'pooled')
  const db = useRuntimeDatabase()
  // Terminate only the backend running this test transaction, not any other pool member.
  await db.transaction(tx => tx.execute(sql`select pg_terminate_backend(pg_backend_pid())`))
})
