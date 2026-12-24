/**
 * Starts `next dev` only when backend/.env.local points at local Docker Postgres.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'

import { assertLocalDevDatabaseForNextDev } from '../../src/lib/local-dev-server-guard.ts'

const backendRoot = path.resolve(import.meta.dirname, '../..')

import '../../src/lib/load-env.ts'

assertLocalDevDatabaseForNextDev({ backendRoot, env: process.env })

const nextArgs = ['dev', ...process.argv.slice(2)]
const result = spawnSync(process.execPath, [path.join(backendRoot, 'node_modules/next/dist/bin/next'), ...nextArgs], {
  cwd: backendRoot,
  stdio: 'inherit',
  env: process.env,
})

process.exit(result.status ?? 1)