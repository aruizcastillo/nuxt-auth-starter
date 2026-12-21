import { drizzle } from 'drizzle-orm/postgres'
import { relations } from '../schema'

// The server caller validates the URL with parseDatabaseConfig(useRuntimeConfig()).
export function createDatabase(databaseUrl: string) {
  return drizzle({
    connection: {
      url: databaseUrl,
      ssl: 'verify-full',
      max: 4,
      connectTimeout: 5_000,
      acquireTimeoutMillis: 10_000,
      idleTimeoutMillis: 5_000,
    },
    relations,
  })
}
