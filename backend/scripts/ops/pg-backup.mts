/**
 * Creates a PostgreSQL custom-format dump to ./backups/ (gitignored).
 * Uses the direct connection. Never prints database credentials.
 */
import 'dotenv/config'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

import { resolveDatabaseTargets, sanitizeDatabaseError, selectActiveDatabaseUrl } from '../../src/lib/database-connection.ts'

let databaseUrl: string
try {
  databaseUrl = selectActiveDatabaseUrl(resolveDatabaseTargets(process.env), true)
} catch (err) {
  console.error(`[pg-backup] ${sanitizeDatabaseError(err instanceof Error ? err.message : err)}`)
  process.exit(1)
}

const outDir = path.resolve(import.meta.dirname, '../../backups')
mkdirSync(outDir, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const outFile = path.join(outDir, `seham-academy-${stamp}.dump`)

const child = spawn(
  'pg_dump',
  ['--format=custom', '--file', outFile, '--dbname', databaseUrl],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  },
)

child.stderr.on('data', (chunk) => process.stderr.write(sanitizeDatabaseError(String(chunk))))
child.on('close', (code) => {
  if (code === 0) {
    console.log(JSON.stringify({ status: 'ok', file: outFile }))
  } else {
    console.error(`[pg-backup] pg_dump failed with code ${code}`)
    process.exit(code ?? 1)
  }
})