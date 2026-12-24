import fs from 'node:fs'
import path from 'node:path'

import {
  isLocalDatabaseUrl,
  isVercelRuntime,
  parseDatabaseUrl,
  resolveDatabaseTargets,
  selectActiveDatabaseUrl,
  type EnvSource,
} from '@/lib/database-connection'

const SETUP_HINT = [
  'Copy backend/.env.local.example to backend/.env.local.',
  'Start local Postgres: docker compose up -d postgres (port 55432).',
  'Set DATABASE_URL and DATABASE_URL_UNPOOLED to 127.0.0.1:55432/seham_latino in .env.local.',
  'Team defaults in .env must not be used as the dev database target.',
].join(' ')

export function isNextDevServerArgv(argv: string[] = process.argv): boolean {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== 'dev') continue
    const prev = (argv[i - 1] ?? '').replace(/\\/g, '/')
    if (prev === 'next' || prev.endsWith('/next') || prev.includes('/next/')) return true
  }
  return false
}

export function shouldEnforceLocalDevDatabase(
  env: EnvSource = process.env,
  argv: string[] = process.argv,
): boolean {
  if (isVercelRuntime(env)) return false
  if (env.VITEST === 'true' || env.VITEST_WORKER_ID) return false
  if ((env.APP_ENV ?? '').toLowerCase() === 'test') return false
  return isNextDevServerArgv(argv)
}

export type LocalDevDatabaseGuardContext = {
  backendRoot: string
  env: EnvSource
}

/**
 * Requires backend/.env.local and a local PostgreSQL URL for `next dev` on a developer machine.
 * Vercel builds/runtimes skip enforcement via {@link shouldEnforceLocalDevDatabase}.
 */
export function assertLocalDevDatabaseForNextDev(ctx: LocalDevDatabaseGuardContext): void {
  const localEnvPath = path.join(ctx.backendRoot, '.env.local')
  if (!fs.existsSync(localEnvPath)) {
    throw new Error(
      `[Seham Academy OS] Refusing local next dev without backend/.env.local. ${SETUP_HINT}`,
    )
  }

  let runtimeUrl: string
  try {
    const targets = resolveDatabaseTargets(ctx.env)
    runtimeUrl = selectActiveDatabaseUrl(targets, false)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new Error(
      `[Seham Academy OS] Refusing local next dev: could not resolve DATABASE_URL. ${detail} ${SETUP_HINT}`,
    )
  }

  if (!isLocalDatabaseUrl(runtimeUrl)) {
    let host = 'remote host'
    try {
      host = parseDatabaseUrl(runtimeUrl, 'DATABASE_URL').hostname
    } catch {
      // keep generic host label
    }
    throw new Error(
      `[Seham Academy OS] Refusing local next dev against remote database (host=${host}). ${SETUP_HINT}`,
    )
  }
}