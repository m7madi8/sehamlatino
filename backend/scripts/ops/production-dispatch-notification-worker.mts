/**
 * Drain queued outbox on Production DB using local Resend/email env (ops machine).
 * Does not touch payment or order rows.
 */
import { config as loadEnv } from 'dotenv'
import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
delete process.env.DATABASE_URL
delete process.env.DATABASE_URI
delete process.env.SEHAM_OPS_DATABASE_URL
loadEnv({ path: path.join(backendRoot, '.env') })

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
delete process.env.DATABASE_URL
delete process.env.DATABASE_URI
delete process.env.SEHAM_OPS_DATABASE_URL
process.env.SEHAM_OPS_DATABASE_URL = dbUrl
process.env.DATABASE_URL = dbUrl
process.env.DATABASE_URI = dbUrl
process.env.APP_ENV = 'production'
process.env.SEHAM_DEPLOYMENT_MODE = 'production'
process.env.EMAIL_PROVIDER = process.env.EMAIL_PROVIDER || 'resend'
process.env.EMAIL_FROM =
  process.env.EMAIL_FROM?.trim() || 'Seham Latino <seham@sehamlatino.co>'
process.env.SERVER_URL = process.env.SERVER_URL?.trim() || 'https://www.sehamlatino.co'
process.env.FRONTEND_URL = process.env.FRONTEND_URL?.trim() || 'https://www.sehamlatino.co'
process.env.EMAIL_FROM =
  process.env.EMAIL_FROM?.trim() || 'Seham Latino <seham@sehamlatino.co>'
process.env.SERVER_URL = process.env.SERVER_URL?.trim() || 'https://www.sehamlatino.co'
process.env.FRONTEND_URL = process.env.FRONTEND_URL?.trim() || 'https://www.sehamlatino.co'

const { resetEnvCacheForTests } = await import('@/lib/env')
resetEnvCacheForTests()

const { getPayload } = await import('payload')
const { default: payloadConfig } = await import('@/payload.config')
const { runNotificationWorker } = await import('@/services/notification-worker')

const payload = await getPayload({ config: payloadConfig })
const summary = await runNotificationWorker(payload, { limit: 25 })
console.log(JSON.stringify(summary))