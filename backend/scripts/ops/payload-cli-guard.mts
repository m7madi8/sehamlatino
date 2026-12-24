/**
 * Wraps Payload CLI: blocks migrate* subcommands against remote DB unless explicitly allowed.
 */
import '../../src/lib/load-env.ts'
import { spawnSync } from 'node:child_process'
import path from 'node:path'

import { assertLocalDatabaseOpsAllowed } from '../../src/lib/local-database-guard.ts'

const backendRoot = path.resolve(import.meta.dirname, '../..')
const args = process.argv.slice(2)
const subcommand = args[0] ?? ''
const isMigrateFamily = subcommand === 'migrate' || subcommand.startsWith('migrate:')

if (isMigrateFamily) {
  try {
    const summary = assertLocalDatabaseOpsAllowed(process.env, 'migrate', { migrating: true })
    console.info(`[payload-cli] migrate allowed target host=${summary.host} local=${summary.local}`)
  } catch (err) {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  }
}

const payloadBin = path.join(backendRoot, 'node_modules', 'payload', 'bin.js')
const result = spawnSync(process.execPath, [payloadBin, ...args], {
  cwd: backendRoot,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, '--no-deprecation'].filter(Boolean).join(' '),
  },
})

process.exit(result.status ?? 1)