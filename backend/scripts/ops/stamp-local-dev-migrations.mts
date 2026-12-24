/**
 * Align local `seham_latino` payload_migrations with test DB (excluding registration migrations),
 * so `npm run migrate` can apply only 20261224_* on a push-initialized dev database.
 */
import { config as loadEnv } from 'dotenv'
import path from 'node:path'
import pg from 'pg'

import { isLocalDatabaseUrl } from '../../src/lib/database-connection.ts'

const backendRoot = path.resolve(import.meta.dirname, '../..')
loadEnv({ path: path.join(backendRoot, 'test.env'), override: true })

const testUrl = process.env.DATABASE_URL?.trim()
if (!testUrl || !isLocalDatabaseUrl(testUrl)) {
  throw new Error('[stamp-local-dev-migrations] Local test.env DATABASE_URL required.')
}

const devUrl = new URL(testUrl)
devUrl.pathname = '/seham_latino'

const testClient = new pg.Client({ connectionString: testUrl })
const devClient = new pg.Client({ connectionString: devUrl.toString() })
await testClient.connect()
await devClient.connect()

try {
  const source = await testClient.query(
    `SELECT name, batch FROM payload_migrations WHERE name <> 'dev' AND name NOT LIKE '20261224%' ORDER BY id`,
  )
  await devClient.query('DELETE FROM payload_migrations')
  for (const row of source.rows) {
    await devClient.query('INSERT INTO payload_migrations (name, batch) VALUES ($1, $2)', [
      row.name,
      row.batch,
    ])
  }
  console.log(JSON.stringify({ status: 'stamped', rows: source.rowCount, database: 'seham_latino' }))
} finally {
  await testClient.end()
  await devClient.end()
}