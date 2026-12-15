import { config as loadEnv } from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const backendRoot = path.resolve(import.meta.dirname, '..')
const e2eEnvPath = path.join(backendRoot, 'e2e.env')
const e2eExample = path.join(backendRoot, 'e2e.env.example')
const testEnvPath = path.join(backendRoot, 'test.env')

function ensureE2eEnv(): void {
  if (fs.existsSync(e2eEnvPath)) return
  if (fs.existsSync(testEnvPath)) {
    const test = fs.readFileSync(testEnvPath, 'utf8')
    const lines = test.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'))
    const map = new Map<string, string>()
    for (const line of lines) {
      const idx = line.indexOf('=')
      if (idx > 0) map.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim())
    }
    const db = map.get('DATABASE_URL')?.replace(/\/[^/]+$/, '/seham_latino_e2e') ?? ''
    const secret = map.get('PAYLOAD_SECRET') ?? 'e2e-test-payload-secret-minimum-32-chars!!'
    const body = [
      'APP_ENV=test',
      'E2E_PORT=3199',
      'SERVER_URL=http://127.0.0.1:3199',
      'FRONTEND_URL=http://127.0.0.1:3199',
      `DATABASE_URL=${db}`,
      `PAYLOAD_SECRET=${secret}`,
      'PAYLOAD_MIGRATING=true',
      '',
    ].join('\n')
    fs.writeFileSync(e2eEnvPath, body, 'utf8')
    console.log('[e2e] Wrote e2e.env from test.env overrides (local only).')
    return
  }
  if (fs.existsSync(e2eExample)) {
    fs.copyFileSync(e2eExample, e2eEnvPath)
    throw new Error('[e2e] Created e2e.env from example — set PAYLOAD_SECRET and DATABASE_URL, then re-run.')
  }
  throw new Error('[e2e] Missing e2e.env — copy e2e.env.example to e2e.env')
}

async function ensureDatabase(databaseUrl: string): Promise<void> {
  const url = new URL(databaseUrl)
  const dbName = url.pathname.replace(/^\//, '')
  url.pathname = '/postgres'
  const client = new pg.Client({ connectionString: url.toString() })
  await client.connect()
  try {
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
    if (exists.rowCount === 0) {
      await client.query(`CREATE DATABASE "${dbName}"`)
      console.log(`[e2e] Created database ${dbName}`)
    }
  } finally {
    await client.end()
  }
}

async function main(): Promise<void> {
  ensureE2eEnv()
  loadEnv({ path: e2eEnvPath, override: true })
  const dbUrl = process.env.DATABASE_URL
  if (!dbUrl) throw new Error('DATABASE_URL missing in e2e.env')
  await ensureDatabase(dbUrl)
  console.log('[e2e] Database ready:', dbUrl.replace(/:[^:@]+@/, ':****@'))
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err)
  if (/ECONNREFUSED|connect ENOENT|Connection terminated/i.test(msg)) {
    console.error(
      [
        '[e2e] Cannot reach PostgreSQL for E2E.',
        'Cause: no server listening (typical: Docker Desktop / postgres container stopped).',
        'Fix:',
        '  1. cd backend && docker compose up -d postgres',
        '  2. docker compose ps   (wait until healthy)',
        '  3. npm run e2e:prepare',
        '  4. npm run e2e:preflight',
        'Database URL host is taken from e2e.env (default 127.0.0.1:55432).',
      ].join('\n'),
    )
  } else {
    console.error(err)
  }
  process.exit(1)
})