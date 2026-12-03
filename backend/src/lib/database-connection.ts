type DeployedAppEnv = 'development' | 'test' | 'staging' | 'production'

/** Loose env bag so callers can pass `process.env` or a test subset. */
export type EnvSource = Record<string, string | undefined>

export type DatabasePoolOptions = {
  connectionString: string
  max: number
  idleTimeoutMillis: number
  connectionTimeoutMillis: number
  allowExitOnIdle: boolean
}

export type RuntimeDatabaseSource = 'DATABASE_URL' | 'DATABASE_URI' | 'POSTGRES_URL'

export type DirectDatabaseSource =
  | 'DATABASE_URL_UNPOOLED'
  | 'DATABASE_URI_UNPOOLED'
  | 'DATABASE_DIRECT_URL'
  | 'POSTGRES_URL_NON_POOLING'
  | 'neon-direct-derived'
  | 'runtime'

export type DatabaseTargets = {
  runtimeUrl: string
  directUrl: string
  runtimeSource: RuntimeDatabaseSource
  directSource: DirectDatabaseSource
}

const RUNTIME_PREFERENCE: RuntimeDatabaseSource[] = ['DATABASE_URI', 'DATABASE_URL', 'POSTGRES_URL']

const DIRECT_PREFERENCE: Array<Exclude<DirectDatabaseSource, 'neon-direct-derived' | 'runtime'>> = [
  'DATABASE_URL_UNPOOLED',
  'DATABASE_URI_UNPOOLED',
  'DATABASE_DIRECT_URL',
  'POSTGRES_URL_NON_POOLING',
]

const VERCEL_POOL_MAX = 3

export function readEnvValue(env: EnvSource, key: string): string | undefined {
  const value = env[key]?.trim()
  return value || undefined
}

export function assertPostgresConnectionString(url: string, name: string): void {
  if (!/^postgres(?:ql)?:\/\//i.test(url)) {
    throw new Error(
      `[Seham Academy OS] ${name} must be a PostgreSQL connection string (postgresql:// or postgres://).`,
    )
  }
}

export function parseDatabaseUrl(url: string, name: string): URL {
  assertPostgresConnectionString(url, name)
  try {
    return new URL(url)
  } catch {
    throw new Error(`[Seham Academy OS] ${name} is not a valid URL.`)
  }
}

export function isLocalDatabaseHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1'
}

export function isLocalDatabaseUrl(url: string): boolean {
  return isLocalDatabaseHost(parseDatabaseUrl(url, 'database').hostname)
}

export function isNeonHost(hostname: string): boolean {
  return hostname.toLowerCase().endsWith('.neon.tech')
}

export function isNeonPoolerUrl(url: string): boolean {
  const hostname = parseDatabaseUrl(url, 'database').hostname
  return isNeonHost(hostname) && hostname.toLowerCase().includes('-pooler.')
}

/** Stable identity for conflict checks. Credentials and query parameters are ignored. */
export function databaseTargetKey(url: string, name: string): string {
  const parsed = parseDatabaseUrl(url, name)
  return `${parsed.hostname.toLowerCase()}|${parsed.pathname}`
}

export function databaseSslMode(url: string): string | null {
  return parseDatabaseUrl(url, 'database').searchParams.get('sslmode')?.toLowerCase() ?? null
}

/**
 * Remote databases must negotiate TLS. Existing sslmode values are preserved.
 * `sslmode=require` stays as written: current node-postgres treats it as verify-full,
 * and Neon's public certificate already verifies under that behavior.
 */
export function ensureRemoteSslMode(url: string, name: string): string {
  const parsed = parseDatabaseUrl(url, name)
  if (isLocalDatabaseHost(parsed.hostname)) return url
  if (parsed.searchParams.has('sslmode')) return url
  const joiner = url.includes('?') ? '&' : '?'
  return `${url}${joiner}sslmode=verify-full`
}

/**
 * Neon documents the direct host as the pooled host with `-pooler` removed.
 * The userinfo and query string are left untouched so credentials are not re-encoded.
 */
export function deriveNeonDirectUrl(url: string): string | undefined {
  const parsed = parseDatabaseUrl(url, 'database')
  if (!isNeonHost(parsed.hostname) || !parsed.hostname.toLowerCase().includes('-pooler.')) {
    return undefined
  }
  const directHost = parsed.hostname.replace(/-pooler\./i, '.')
  const needle = `@${parsed.hostname}`
  const index = url.indexOf(needle)
  if (index === -1) return undefined
  return `${url.slice(0, index)}@${directHost}${url.slice(index + needle.length)}`
}

function valuesWithKeys(env: EnvSource, keys: readonly string[]): Array<{ key: string; value: string }> {
  const found: Array<{ key: string; value: string }> = []
  for (const key of keys) {
    const value = readEnvValue(env, key)
    if (value) found.push({ key, value })
  }
  return found
}

function assertSameDatabaseTarget(found: Array<{ key: string; value: string }>): void {
  const keys = found.map((entry) => databaseTargetKey(entry.value, entry.key))
  const unique = new Set(keys)
  if (unique.size <= 1) return
  const names = found.map((entry) => entry.key).join(', ')
  throw new Error(
    `[Seham Academy OS] ${names} point at different databases. Set one connection string, or point every alias at the same host and database.`,
  )
}

export function resolveDatabaseTargets(env: EnvSource): DatabaseTargets {
  const runtimeFound = valuesWithKeys(env, RUNTIME_PREFERENCE)
  if (runtimeFound.length === 0) {
    throw new Error(
      '[Seham Academy OS] Missing DATABASE_URI or DATABASE_URL. Set the Neon pooled connection string in the server environment. Never commit it.',
    )
  }
  assertSameDatabaseTarget(runtimeFound)

  const runtimeEntry =
    runtimeFound.find((entry) => entry.key === 'DATABASE_URI') ??
    runtimeFound.find((entry) => entry.key === 'DATABASE_URL') ??
    runtimeFound[0]
  if (!runtimeEntry) {
    throw new Error('[Seham Academy OS] Missing DATABASE_URI or DATABASE_URL.')
  }

  const runtimeUrl = ensureRemoteSslMode(runtimeEntry.value, runtimeEntry.key)
  const directFound = valuesWithKeys(env, DIRECT_PREFERENCE)
  assertSameDatabaseTarget(directFound)

  const explicitDirect =
    DIRECT_PREFERENCE.map((key) => directFound.find((entry) => entry.key === key)).find(Boolean) ?? null

  if (explicitDirect) {
    return {
      runtimeUrl,
      directUrl: ensureRemoteSslMode(explicitDirect.value, explicitDirect.key),
      runtimeSource: runtimeEntry.key as RuntimeDatabaseSource,
      directSource: explicitDirect.key as DirectDatabaseSource,
    }
  }

  const derived = deriveNeonDirectUrl(runtimeUrl)
  if (derived) {
    return {
      runtimeUrl,
      directUrl: derived,
      runtimeSource: runtimeEntry.key as RuntimeDatabaseSource,
      directSource: 'neon-direct-derived',
    }
  }

  return {
    runtimeUrl,
    directUrl: runtimeUrl,
    runtimeSource: runtimeEntry.key as RuntimeDatabaseSource,
    directSource: 'runtime',
  }
}

export function isPayloadMigrationProcess(env: EnvSource = process.env): boolean {
  return env.PAYLOAD_MIGRATING === 'true'
}

export function selectActiveDatabaseUrl(targets: DatabaseTargets, migrating: boolean): string {
  if (!migrating) return targets.runtimeUrl
  if (isNeonPoolerUrl(targets.directUrl)) {
    throw new Error(
      '[Seham Academy OS] Refusing to run migrations through a Neon pooled host. Set DATABASE_URL_UNPOOLED to the direct Neon connection string.',
    )
  }
  return targets.directUrl
}

export function isVercelRuntime(env: EnvSource): boolean {
  return env.VERCEL === '1'
}

export function resolvePoolMax(env: EnvSource): number {
  const raw = readEnvValue(env, 'DATABASE_POOL_MAX')
  const fallback = isVercelRuntime(env) ? 1 : 12
  if (!raw) return fallback
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 1) {
    throw new Error('[Seham Academy OS] DATABASE_POOL_MAX must be a positive integer.')
  }
  if (isVercelRuntime(env) && parsed > VERCEL_POOL_MAX) {
    throw new Error(
      `[Seham Academy OS] DATABASE_POOL_MAX must be 1–${VERCEL_POOL_MAX} on Vercel. Leave it unset to use 1 connection per serverless instance, and use the Neon pooled (-pooler) connection string.`,
    )
  }
  return parsed
}

export function buildPgPoolConfig(connectionString: string, env: EnvSource = process.env): DatabasePoolOptions {
  const serverless = isVercelRuntime(env)
  return {
    connectionString,
    max: resolvePoolMax(env),
    idleTimeoutMillis: serverless ? 5_000 : 30_000,
    connectionTimeoutMillis: serverless ? 15_000 : 10_000,
    allowExitOnIdle: serverless,
  }
}

/**
 * Drizzle schema push is allowed only for local development and test databases.
 * Staging, production, and any remote host — including Neon — never auto-sync.
 */
export function shouldPushDatabaseSchema(appEnv: DeployedAppEnv, connectionString: string): boolean {
  if (appEnv === 'staging' || appEnv === 'production') return false
  return isLocalDatabaseUrl(connectionString)
}

export function assertVercelDatabaseIsolation(env: EnvSource, appEnv: DeployedAppEnv): void {
  if (env.VERCEL_ENV === 'preview') {
    if (appEnv === 'production') {
      throw new Error(
        '[Seham Academy OS] Preview deployments cannot use APP_ENV=production. Point them at an isolated Neon branch.',
      )
    }
    if (env.ALLOW_PREVIEW_DATABASE !== 'true') {
      throw new Error(
        '[Seham Academy OS] Preview deployments are blocked. Use a separate Neon branch for DATABASE_URI, then set ALLOW_PREVIEW_DATABASE=true. Do not reuse the production database.',
      )
    }
  }

  if (env.VERCEL_ENV === 'production' && (appEnv === 'development' || appEnv === 'test')) {
    throw new Error(
      '[Seham Academy OS] Vercel production cannot run with APP_ENV=development or APP_ENV=test.',
    )
  }
}

export function remoteSslModeAllowed(url: string): boolean {
  const mode = databaseSslMode(url)
  return mode === 'require' || mode === 'verify-full' || mode === 'verify-ca'
}

/** Removes connection strings and password fragments before anything is logged. */
export function sanitizeDatabaseError(message: unknown): string {
  return String(message)
    .replace(/postgres(?:ql)?:\/\/\S+/gi, 'postgresql://***')
    .replace(/\bpassword=\S+/gi, 'password=***')
}
