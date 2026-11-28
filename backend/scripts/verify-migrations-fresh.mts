import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const backendRoot = path.resolve(import.meta.dirname, '..')
const dbName = `seham_migration_verify_${Date.now()}`

async function main(): Promise<void> {
  const base =
    process.env.DATABASE_URL ??
    'postgresql://seham:seham_dev_change_me@127.0.0.1:55432/seham_latino'
  const adminUrl = base.replace(/\/[^/]+$/, '/postgres')

  const client = new pg.Client({ connectionString: adminUrl })
  await client.connect()
  try {
    await client.query(`CREATE DATABASE "${dbName}"`)
    console.log(`[migrate-verify] Created ${dbName}`)
  } finally {
    await client.end()
  }

  const targetUrl = base.replace(/\/[^/]+$/, `/${dbName}`)
  const secret = process.env.PAYLOAD_SECRET ?? 'migration-verify-secret-minimum-32-chars-x'
  const env = {
    ...process.env,
    DATABASE_URL: targetUrl,
    PAYLOAD_SECRET: secret,
    APP_ENV: 'test',
    SERVER_URL: 'http://127.0.0.1:3198',
    FRONTEND_URL: 'http://127.0.0.1:3198',
  }

  const run = (cmd: string) => execSync(cmd, { cwd: backendRoot, stdio: 'inherit', env, shell: true })

  run('echo y | npm run payload -- migrate:fresh')
  run('npm run seed:catalog')

  const check = new pg.Client({ connectionString: targetUrl })
  await check.connect()
  const tables = await check.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('orders','payments','enrollments','lessons') ORDER BY tablename`,
  )
  console.log('[migrate-verify] Tables:', tables.rows.map((r) => r.tablename).join(', '))
  await check.end()

  const dropClient = new pg.Client({ connectionString: adminUrl })
  await dropClient.connect()
  await dropClient.query(`DROP DATABASE "${dbName}" WITH (FORCE)`)
  await dropClient.end()
  console.log('[migrate-verify] Fresh chain OK; dropped temp database.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})