import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { Database } from '../../server/database'
import { account, user } from '../../server/database/schema/auth'

export async function withAuthWriteFailure(
  db: Database,
  failure: 'password-update' | 'registration-commit',
  fixtureValue: string,
  run: () => Promise<void>,
) {
  // PostgreSQL does not accept bind parameters in CREATE TRIGGER. Only interpolate fixture IDs and emails.
  if (!/^[\w@.-]+$/.test(fixtureValue)) throw new Error('Invalid auth fixture value')
  const literal = sql.raw(`'${fixtureValue}'`)
  const name = sql.identifier(`auth_fixture_${randomUUID().replaceAll('-', '')}`)
  const table = failure === 'password-update' ? account : user
  const trigger = failure === 'password-update'
    ? sql`TRIGGER ${name} BEFORE UPDATE OF password ON ${table} FOR EACH ROW
        WHEN (NEW.user_id = ${literal} AND NEW.password IS DISTINCT FROM OLD.password)`
    : sql`CONSTRAINT TRIGGER ${name} AFTER INSERT ON ${table} DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW WHEN (NEW.email = ${literal})`

  await db.transaction(async (tx) => {
    await tx.execute(sql`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Auth integration fixture rejected write'; END;
      $$`)
    await tx.execute(sql`CREATE ${trigger} EXECUTE FUNCTION ${name}()`)
  })

  try {
    await run()
  }
  finally {
    await db.transaction(async (tx) => {
      await tx.execute(sql`DROP TRIGGER ${name} ON ${table}`)
      await tx.execute(sql`DROP FUNCTION ${name}()`)
    })
  }
}
