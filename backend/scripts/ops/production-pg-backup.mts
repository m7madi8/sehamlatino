/**
 * Creates a PostgreSQL custom-format dump of production to ./backups/
 * Uses the direct Neon production connection. Never prints credentials.
 */
import { config as loadDotenv } from 'dotenv'
import { execSync, spawn } from 'node:child_process'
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
const bakPath = `${localPath}.backup-bak`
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

const databaseUrl = productionDirectUrl()

const outDir = path.resolve(backendRoot, 'backups')
fs.mkdirSync(outDir, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const outFile = path.join(outDir, `seham-academy-production-${stamp}.dump`)

const child = spawn(
  'pg_dump',
  ['--format=custom', '--file', outFile, '--dbname', databaseUrl],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
  },
)

child.stderr.on('data', (chunk) => process.stderr.write(String(chunk)))
child.on('close', (code) => {
  restoreLocalFile()
  if (code === 0) {
    console.log(JSON.stringify({ status: 'ok', file: outFile }))
  } else {
    console.error(`[production-pg-backup] pg_dump failed with code ${code}`)
    process.exit(code ?? 1)
  }
})
