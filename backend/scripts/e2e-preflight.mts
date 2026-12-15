/**
 * Preconditions for Playwright fullstack (no secrets printed).
 * Usage: npm run e2e:preflight
 */
import { config as loadEnv } from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const backendRoot = path.resolve(import.meta.dirname, '..')
const e2eEnvPath = path.join(backendRoot, 'e2e.env')

function fail(message: string): never {
  console.error(`[e2e-preflight] FAIL: ${message}`)
  process.exit(1)
}

function ok(message: string): void {
  console.log(`[e2e-preflight] OK: ${message}`)
}

async function pingDatabase(databaseUrl: string): Promise<void> {
  const client = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 5_000 })
  try {
    await client.connect()
    await client.query('SELECT 1')
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : ''
    if (code === 'ECONNREFUSED' || /ECONNREFUSED/.test(String(err))) {
      fail(
        [
          'PostgreSQL is not reachable (ECONNREFUSED).',
          'Start local Postgres:',
          '  cd backend',
          '  docker compose up -d postgres',
          'Wait until healthy (docker compose ps), then:',
          '  npm run e2e:prepare',
        ].join('\n'),
      )
    }
    throw err
  } finally {
    await client.end().catch(() => undefined)
  }
}

async function main(): Promise<void> {
  if (!fs.existsSync(e2eEnvPath)) {
    fail('Missing e2e.env — copy e2e.env.example to e2e.env, then run npm run e2e:prepare')
  }
  loadEnv({ path: e2eEnvPath, override: true })
  const dbUrl = process.env.DATABASE_URL
  if (!dbUrl) fail('DATABASE_URL missing in e2e.env')
  const secret = process.env.PAYLOAD_SECRET || ''
  if (secret.length < 32 || secret.includes('REPLACE')) {
    fail('PAYLOAD_SECRET in e2e.env must be at least 32 chars (not placeholder)')
  }
  await pingDatabase(dbUrl)
  ok('e2e.env present and PostgreSQL accepts connections')
  ok('Next: npm run test:e2e:fullstack -- --grep "Hyp return"')
}

main().catch((err) => {
  console.error('[e2e-preflight]', err instanceof Error ? err.message : err)
  process.exit(1)
})