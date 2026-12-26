/**
 * Checks migration status on production database
 * Uses Neon direct production host only.
 */
import { config as loadDotenv } from 'dotenv'
import { execSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PROJECT_ID = 'autumn-glitter-07142316'
const EXPECTED_HOST = 'ep-shy-haze-bg0sfm9x.c-9.eu-central-1.aws.neon.tech'
const EXPECTED_DB = 'neondb'

function productionDirectUrl(): string {
  const out = execSync(`neon connection-string production --project-id ${PROJECT_ID}`, {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
    cwd: backendRoot,
  })
  const line = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('postgres'))
  if (!line) throw new Error('Neon production connection string missing.')
  const u = new URL(line.replace(/^postgresql:/, 'postgres:'))
  if (u.hostname !== EXPECTED_HOST) throw new Error(`Wrong host: ${u.hostname}`)
  if (u.hostname.includes('-pooler')) throw new Error('Pooled host refused.')
  if (decodeURIComponent(u.pathname.replace(/^\//, '')) !== EXPECTED_DB) {
    throw new Error('Wrong database name.')
  }
  return line
}

const localPath = path.join(backendRoot, '.env.local')
const bakPath = `${localPath}.status-bak`
let restoredLocal = false

function restoreLocalFile(): void {
  if (restoredLocal) return
  if (fs.existsSync(bakPath)) {
    if (fs.existsSync(localPath)) fs.unlinkSync(localPath)
    fs.renameSync(bakPath, localPath)
  }
  restoredLocal = true
}

process.on('exit', restoreLocalFile)
process.on('SIGINT', () => {
  restoreLocalFile()
  process.exit(130)
})

if (fs.existsSync(localPath)) {
  if (fs.existsSync(bakPath)) fs.unlinkSync(bakPath)
  fs.renameSync(localPath, bakPath)
}

loadDotenv({ path: path.join(backendRoot, '.env') })
if (!process.env.PAYLOAD_SECRET?.trim()) {
  console.error('[production-migrate-status] PAYLOAD_SECRET required in backend/.env for Payload migrate.')
  process.exit(1)
}

const dbUrl = productionDirectUrl()

const childEnv = {
  ...process.env,
  NODE_OPTIONS: '--use-system-ca',
  APP_ENV: 'development',
  ALLOW_REMOTE_DATABASE_OPS: 'true',
  DATABASE_URL: dbUrl,
  DATABASE_URI: dbUrl,
  DATABASE_URL_UNPOOLED: dbUrl,
  POSTGRES_URL: dbUrl,
  POSTGRES_URL_NON_POOLING: dbUrl,
}

console.info(
  `[production-migrate-status] target host=${EXPECTED_HOST} db=${EXPECTED_DB}`,
)

const result = spawnSync('npm', ['run', 'migrate:status'], {
  cwd: backendRoot,
  env: childEnv,
  stdio: 'inherit',
  shell: true,
})

restoreLocalFile()

if (result.status !== 0) {
  process.exit(result.status ?? 1)
}

console.info('[production-migrate-status] status check finished.')
