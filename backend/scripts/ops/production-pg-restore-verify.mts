/**
 * Restores a custom dump into an isolated Neon branch (never production).
 * Connection string from Neon CLI — never logged.
 */
import { execSync, spawnSync } from 'node:child_process'

const PROJECT_ID = 'autumn-glitter-07142316'
const VERIFY_BRANCH = process.env.RESTORE_VERIFY_BRANCH ?? 'restore-verify-20261224'
const dumpFile = process.argv[2]

if (!dumpFile) {
  console.error('Usage: tsx production-pg-restore-verify.mts <file.dump>')
  process.exit(1)
}

function neonUrl(branch: string): string {
  const out = execSync(`neon connection-string ${branch} --project-id ${PROJECT_ID}`, {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
  })
  const line = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('postgres'))
  if (!line) throw new Error('No connection string from Neon CLI.')
  return line
}

const url = neonUrl(VERIFY_BRANCH)
const host = new URL(url.replace(/^postgresql:/, 'postgres:')).hostname
if (host.includes('ep-shy-haze-bg0sfm9x')) {
  console.error('[restore-verify] Refusing restore into production host.')
  process.exit(1)
}

const pgRestore =
  process.env.PG_RESTORE_PATH ?? 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe'

const restore = spawnSync(
  pgRestore,
  ['--clean', '--if-exists', '--no-owner', '--no-acl', '--dbname', url, dumpFile],
  { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 },
)

const stderr = (restore.stderr ?? '').replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[redacted]')
if (stderr.trim()) process.stderr.write(stderr)

if (restore.status !== 0) {
  console.error(`[restore-verify] pg_restore exit ${restore.status}`)
  process.exit(restore.status ?? 1)
}

console.log(JSON.stringify({ status: 'ok', branch: VERIFY_BRANCH, verifyHost: host }))