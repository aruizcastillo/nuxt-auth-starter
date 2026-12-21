import { useRuntimeConfig } from 'nuxt/server'
import { createDatabase, type Database } from './index'
import { parseDatabaseConfig } from './config'

let database: Database | undefined

export function useRuntimeDatabase() {
  database ??= createDatabase(parseDatabaseConfig(useRuntimeConfig()).databaseUrl)
  return database
}

export async function closeRuntimeDatabase() {
  await database?.$client.end()
}
