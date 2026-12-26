/**
 * Load env for local CLI and Next.js server bootstrap.
 * Order: `.env` (optional team defaults) → `.env.local` (gitignored, wins for local Docker).
 * When DATABASE_URL is local after load, pin all DB aliases so a stale DATABASE_URI cannot point at Neon.
 */
import { config as loadDotenv } from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'url'

import {
  isLocalDatabaseUrl,
  type EnvSource,
  resolveDatabaseTargets,
  selectActiveDatabaseUrl,
} from '@/lib/database-connection'
import { assertLocalDatabaseOpsAllowed } from '@/lib/local-database-guard'
import {
  assertLocalDevDatabaseForNextDev,
  shouldEnforceLocalDevDatabase,
} from '@/lib/local-dev-server-guard'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const DATABASE_ALIAS_KEYS = [
  'DATABASE_URL',
  'DATABASE_URI',
  'DATABASE_URL_UNPOOLED',
  'DATABASE_URI_UNPOOLED',
  'DATABASE_DIRECT_URL',
  'POSTGRES_URL',
  'POSTGRES_URL_NON_POOLING',
] as const

function envFileLoaded(): void {
  if (process.env.SEHAM_OPS_SKIP_DOTENV === '1') return
  const envPath = path.join(backendRoot, '.env')
  if (fs.existsSync(envPath)) {
    loadDotenv({ path: envPath })
  }
  const localPath = path.join(backendRoot, '.env.local')
  if (fs.existsSync(localPath)) {
    loadDotenv({ path: localPath, override: true })
  }
}

/** Blocks `payload ... migrate*` when invoked directly (not only via guarded npm scripts). */
function guardDirectPayloadMigrateCli(): void {
  const argv = process.argv.map((a) => a.replace(/\\/g, '/'))
  const migrateArg = argv.find((a) => a === 'migrate' || a.startsWith('migrate:'))
  if (!migrateArg) return
  if (argv.some((a) => a.includes('migrate-with-lock'))) return
  const payloadCli =
    argv.some((a) => a.includes('/payload/bin')) ||
    argv.some((a, i) => argv[i + 1] === 'migrate' || argv[i + 1]?.startsWith('migrate:'))
  if (!payloadCli) return
  assertLocalDatabaseOpsAllowed(process.env, 'migrate', { migrating: true })
}

/** Production ops scripts set this so .env.local split-brain does not override Neon. */
function forceOpsDatabaseOverride(env: EnvSource = process.env): void {
  const forced = String(env.SEHAM_OPS_DATABASE_URL || '').trim()
  if (!forced) return
  for (const key of DATABASE_ALIAS_KEYS) {
    env[key] = forced
  }
}

function pinLocalDatabaseAliases(env: EnvSource = process.env): void {
  let runtimeUrl: string
  try {
    const targets = resolveDatabaseTargets(env)
    runtimeUrl = selectActiveDatabaseUrl(targets, env.PAYLOAD_MIGRATING === 'true')
  } catch {
    return
  }
  if (!isLocalDatabaseUrl(runtimeUrl)) return
  for (const key of DATABASE_ALIAS_KEYS) {
    env[key] = runtimeUrl
  }
}

let loaded = false

function testDatabaseAlreadyPinned(): boolean {
  const url = process.env.DATABASE_URL?.trim() ?? ''
  if (process.env.APP_ENV !== 'test' || !url) return false
  try {
    return isLocalDatabaseUrl(url) && /test|e2e|restore/i.test(new URL(url).pathname.replace(/^\//, ''))
  } catch {
    return false
  }
}

/** Idempotent — safe to call from payload.config and ops scripts. */
export function loadProjectEnv(): void {
  if (loaded) return
  if (testDatabaseAlreadyPinned()) {
    pinLocalDatabaseAliases()
    loaded = true
    return
  }
  envFileLoaded()
  forceOpsDatabaseOverride()
  pinLocalDatabaseAliases()
  if (shouldEnforceLocalDevDatabase(process.env, process.argv)) {
    assertLocalDevDatabaseForNextDev({ backendRoot, env: process.env })
  }
  guardDirectPayloadMigrateCli()
  loaded = true
}

loadProjectEnv()