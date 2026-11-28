/**
 * Restores a pg_dump custom file into DATABASE_URL.
 * Safety: refuses URLs that do not include "seham_restore" in the database name unless --force.
 */
import { spawn } from 'node:child_process'

const dumpFile = process.argv[2]
const force = process.argv.includes('--force')

if (!dumpFile) {
  console.error('Usage: tsx scripts/ops/pg-restore.mts <file.dump> [--force]')
  process.exit(1)
}

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('[pg-restore] DATABASE_URL is required.')
  process.exit(1)
}

const dbName = databaseUrl.split('/').pop()?.split('?')[0] ?? ''
if (!force && !dbName.includes('restore') && !dbName.includes('test')) {
  console.error(
    '[pg-restore] Refusing restore into non-isolated database. Use a *_restore database or --force.',
  )
  process.exit(1)
}

const child = spawn('pg_restore', ['--clean', '--if-exists', '--dbname', databaseUrl, dumpFile], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: process.platform === 'win32',
})

child.stderr.on('data', (chunk) => process.stderr.write(chunk))
child.on('close', (code) => {
  if (code === 0) {
    console.log(JSON.stringify({ status: 'ok' }))
  } else {
    console.error(`[pg-restore] pg_restore failed with code ${code}`)
    process.exit(code ?? 1)
  }
})