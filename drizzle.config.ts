import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'
import { createPool } from 'drizzle-orm/postgres'

const databaseUrl = process.env.DATABASE_URL_UNPOOLED

export default defineConfig({
  dialect: 'postgresql',
  schema: './server/database/schema/*.ts',
  out: './server/database/migrations',
  ...(databaseUrl && {
    dbCredentials: {
      client: createPool({
        url: databaseUrl,
        ssl: 'verify-full',
        max: 1,
        connectTimeout: 5_000,
        acquireTimeoutMillis: 10_000,
        idleTimeoutMillis: 5_000,
      }),
    },
  }),
})
