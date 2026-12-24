import {
  isLocalDatabaseUrl,
  isNeonHost,
  parseDatabaseUrl,
  type EnvSource,
  resolveDatabaseTargets,
  selectActiveDatabaseUrl,
} from '@/lib/database-connection'

export type LocalDatabaseOp = 'migrate' | 'seed' | 'schema-push'

export type DatabaseTargetSummary = {
  host: string
  port: string
  database: string
  local: boolean
  neon: boolean
  directSource: string
}

export function summarizeDatabaseTarget(env: EnvSource, migrating: boolean): DatabaseTargetSummary {
  const targets = resolveDatabaseTargets(env)
  const url = selectActiveDatabaseUrl(targets, migrating)
  const parsed = parseDatabaseUrl(url, 'database')
  return {
    host: parsed.hostname,
    port: parsed.port || '5432',
    database: decodeURIComponent(parsed.pathname.replace(/^\//, '')),
    local: isLocalDatabaseUrl(url),
    neon: isNeonHost(parsed.hostname),
    directSource: targets.directSource,
  }
}

/**
 * Blocks accidental migrate/seed against remote hosts unless ALLOW_REMOTE_DATABASE_OPS=true.
 * Production APP_ENV never bypasses (deploy pipelines must not set the allow flag on prod).
 */
export function assertLocalDatabaseOpsAllowed(
  env: EnvSource,
  operation: LocalDatabaseOp,
  options?: { migrating?: boolean },
): DatabaseTargetSummary {
  const migrating = options?.migrating ?? operation === 'migrate'
  const summary = summarizeDatabaseTarget(env, migrating)

  if (summary.local) return summary

  const appEnv = (env.APP_ENV ?? 'development').toLowerCase()
  if (appEnv === 'production' || appEnv === 'staging') {
    throw new Error(
      `[Seham Academy OS] Refusing local ${operation} while APP_ENV=${appEnv} on a remote database (${summary.host}).`,
    )
  }

  if (env.ALLOW_REMOTE_DATABASE_OPS === 'true') {
    return summary
  }

  throw new Error(
    [
      `[Seham Academy OS] Refusing ${operation} against remote database.`,
      `Target: ${summary.host}/${summary.database} (neon=${summary.neon}).`,
      'Create backend/.env.local from .env.local.example (Docker on 127.0.0.1:55432),',
      'or set ALLOW_REMOTE_DATABASE_OPS=true only when you intentionally target a remote branch.',
    ].join(' '),
  )
}