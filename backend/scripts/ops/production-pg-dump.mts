/**
 * Production backup — uses Neon CLI connection string (never logged).
 * Verifies direct host before pg_dump.
 */
import { execSync, spawnSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import path from 'node:path'

const PROJECT_ID = 'autumn-glitter-07142316'
const EXPECTED_DIRECT_HOST = 'ep-shy-haze-bg0sfm9x.c-9.eu-central-1.aws.neon.tech'
const EXPECTED_DB = 'neondb'
const OUT_DIR = path.resolve(import.meta.dirname, '../../../backups-production')

function neonDirectUrl(): string {
  const out = execSync(`neon connection-string production --project-id ${PROJECT_ID}`, {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
  })
  const line = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('postgres'))
  if (!line) throw new Error('Neon CLI did not return a connection string.')
  return line
}

function assertTarget(url: string): void {
  const normalized = url.replace(/^postgresql:/, 'postgres:')
  const u = new URL(normalized)
  if (u.hostname !== EXPECTED_DIRECT_HOST) {
    throw new Error(`Refusing backup: host ${u.hostname} !== ${EXPECTED_DIRECT_HOST}`)
  }
  if (u.hostname.includes('-pooler')) {
    throw new Error('Refusing backup: pooled host detected.')
  }
  const db = decodeURIComponent(u.pathname.replace(/^\//, ''))
  if (db !== EXPECTED_DB) {
    throw new Error(`Refusing backup: database ${db} !== ${EXPECTED_DB}`)
  }
}

const pgDump =
  process.env.PG_DUMP_PATH ??
  'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe'

mkdirSync(OUT_DIR, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const outFile = path.join(OUT_DIR, `production-${stamp}.dump`)

const dbUrl = neonDirectUrl()
assertTarget(dbUrl)

const dump = spawnSync(pgDump, ['--format=custom', '--file', outFile, '--dbname', dbUrl], {
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
})

if (dump.status !== 0) {
  console.error('[production-pg-dump] pg_dump failed')
  if (dump.stderr) process.stderr.write(dump.stderr.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[redacted]'))
  process.exit(dump.status ?? 1)
}

const size = statSync(outFile).size
const list = spawnSync(
  process.env.PG_RESTORE_PATH ?? 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe',
  ['--list', outFile],
  { encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 },
)
if (list.status !== 0) {
  console.error('[production-pg-dump] pg_restore --list failed')
  process.exit(list.status ?? 1)
}

const tocLines = (list.stdout ?? '').split(/\r?\n/).filter(Boolean).length
console.log(
  JSON.stringify({
    status: 'ok',
    file: outFile,
    bytes: size,
    tocEntries: tocLines,
    host: EXPECTED_DIRECT_HOST,
    database: EXPECTED_DB,
  }),
)