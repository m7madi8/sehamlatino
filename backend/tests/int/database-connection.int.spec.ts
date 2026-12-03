import { describe, expect, it } from 'vitest'

import {
  assertVercelDatabaseIsolation,
  buildPgPoolConfig,
  deriveNeonDirectUrl,
  ensureRemoteSslMode,
  resolveDatabaseTargets,
  resolvePoolMax,
  sanitizeDatabaseError,
  selectActiveDatabaseUrl,
  shouldPushDatabaseSchema,
} from '@/lib/database-connection'

const LOCAL = 'postgresql://seham:seham_dev_change_me@127.0.0.1:55432/seham_latino'
const POOLED =
  'postgresql://neondb_owner:secret@ep-example-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require'
const DIRECT =
  'postgresql://neondb_owner:secret@ep-example.us-east-1.aws.neon.tech/neondb?sslmode=require'

describe('database connection resolution', () => {
  it('accepts DATABASE_URI when DATABASE_URL is absent', () => {
    const targets = resolveDatabaseTargets({ DATABASE_URI: POOLED })
    expect(targets.runtimeSource).toBe('DATABASE_URI')
    expect(targets.runtimeUrl).toBe(POOLED)
    expect(targets.directSource).toBe('neon-direct-derived')
    expect(targets.directUrl).toBe(DIRECT)
  })

  it('prefers DATABASE_URI when it names the same database as DATABASE_URL', () => {
    const targets = resolveDatabaseTargets({
      DATABASE_URL: POOLED,
      DATABASE_URI: `${POOLED}&application_name=seham`,
    })
    expect(targets.runtimeSource).toBe('DATABASE_URI')
    expect(targets.runtimeUrl).toContain('application_name=seham')
  })

  it('rejects aliases that point at different databases', () => {
    expect(() =>
      resolveDatabaseTargets({
        DATABASE_URL: POOLED,
        DATABASE_URI: DIRECT,
      }),
    ).toThrow(/different databases/)
  })

  it('uses an explicit direct connection for migrations', () => {
    const unpooled = 'postgresql://neondb_owner:secret@ep-direct.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full'
    const targets = resolveDatabaseTargets({
      DATABASE_URI: POOLED,
      DATABASE_URL_UNPOOLED: unpooled,
    })
    expect(selectActiveDatabaseUrl(targets, false)).toBe(POOLED)
    expect(selectActiveDatabaseUrl(targets, true)).toBe(unpooled)
  })

  it('refuses to migrate through a Neon pooler host', () => {
    const targets = resolveDatabaseTargets({ DATABASE_URI: POOLED })
    targets.directUrl = POOLED
    targets.directSource = 'runtime'
    expect(() => selectActiveDatabaseUrl(targets, true)).toThrow(/pooled host/)
  })

  it('does not rewrite local connection strings', () => {
    expect(ensureRemoteSslMode(LOCAL, 'DATABASE_URL')).toBe(LOCAL)
    expect(deriveNeonDirectUrl(LOCAL)).toBeUndefined()
  })

  it('adds verify-full when a remote URL omits sslmode', () => {
    const remote = 'postgresql://user:pass@db.example.com:5432/seham'
    expect(ensureRemoteSslMode(remote, 'DATABASE_URL')).toBe(`${remote}?sslmode=verify-full`)
  })

  it('keeps password encoding when deriving the Neon direct host', () => {
    const pooled =
      'postgresql://user:p%40ss@ep-example-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require'
    expect(deriveNeonDirectUrl(pooled)).toBe(
      'postgresql://user:p%40ss@ep-example.us-east-1.aws.neon.tech/neondb?sslmode=require',
    )
  })

  it('uses one connection on Vercel and rejects oversized pools', () => {
    expect(resolvePoolMax({})).toBe(12)
    expect(resolvePoolMax({ VERCEL: '1' })).toBe(1)
    expect(resolvePoolMax({ VERCEL: '1', DATABASE_POOL_MAX: '2' })).toBe(2)
    expect(() => resolvePoolMax({ VERCEL: '1', DATABASE_POOL_MAX: '12' })).toThrow(/1–3/)
    expect(buildPgPoolConfig(POOLED, { VERCEL: '1' })).toMatchObject({
      connectionString: POOLED,
      max: 1,
      allowExitOnIdle: true,
    })
  })

  it('pushes schema only for local development and test databases', () => {
    expect(shouldPushDatabaseSchema('development', LOCAL)).toBe(true)
    expect(shouldPushDatabaseSchema('test', LOCAL)).toBe(true)
    expect(shouldPushDatabaseSchema('development', POOLED)).toBe(false)
    expect(shouldPushDatabaseSchema('production', LOCAL)).toBe(false)
    expect(shouldPushDatabaseSchema('production', POOLED)).toBe(false)
    expect(shouldPushDatabaseSchema('staging', POOLED)).toBe(false)
  })

  it('blocks preview deployments from using the production application mode', () => {
    expect(() => assertVercelDatabaseIsolation({ VERCEL_ENV: 'preview' }, 'production')).toThrow(
      /APP_ENV=production/,
    )
    expect(() => assertVercelDatabaseIsolation({ VERCEL_ENV: 'preview' }, 'staging')).toThrow(
      /ALLOW_PREVIEW_DATABASE/,
    )
    expect(() =>
      assertVercelDatabaseIsolation({ VERCEL_ENV: 'preview', ALLOW_PREVIEW_DATABASE: 'true' }, 'staging'),
    ).not.toThrow()
    expect(() => assertVercelDatabaseIsolation({ VERCEL_ENV: 'production' }, 'development')).toThrow(
      /APP_ENV=development/,
    )
  })

  it('strips credentials from database errors', () => {
    const sanitized = sanitizeDatabaseError(
      'connect failed postgres://neondb_owner:super-secret@ep-example.neon.tech/neondb password=super-secret',
    )
    expect(sanitized).not.toContain('super-secret')
    expect(sanitized).toContain('postgresql://***')
    expect(sanitized).toContain('password=***')
  })
})
