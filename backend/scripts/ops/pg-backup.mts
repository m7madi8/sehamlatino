/**
 * Creates a PostgreSQL custom-format dump to ./backups/ (gitignored).
 * Never prints DATABASE_URL credentials.
 */
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('[pg-backup] DATABASE_URL is required.')
  process.exit(1)
}

const outDir = path.resolve(import.meta.dirname, '../../backups')
mkdirSync(outDir, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const outFile = path.join(outDir, `seham-academy-${stamp}.dump`)

const child = spawn('pg_dump', ['--format=custom', '--file', outFile, databaseUrl], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: process.platform === 'win32',
})

child.stderr.on('data', (chunk) => process.stderr.write(chunk))
child.on('close', (code) => {
  if (code === 0) {
    console.log(JSON.stringify({ status: 'ok', file: outFile }))
  } else {
    console.error(`[pg-backup] pg_dump failed with code ${code}`)
    process.exit(code ?? 1)
  }
})