/**
 * READ-ONLY: pull Vercel env to temp files, print DATABASE_* hostnames only, delete temps.
 * Requires authenticated Vercel CLI. Does not modify Vercel or Neon.
 */
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const backendRoot = path.resolve(import.meta.dirname, '../..')
const envNames = ['production', 'preview', 'development'] as const
const keys = [
  'DATABASE_URI',
  'DATABASE_URL',
  'DATABASE_URI_UNPOOLED',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL',
  'POSTGRES_URL_NON_POOLING',
] as const

const targetHost = 'ep-sparkling-butterfly-bgy1mfbs.c-9.eu-central-1.aws.neon.tech'
const poolerSuffix = '-pooler'

function hostFamily(hostname: string): string {
  return hostname.replace(new RegExp(`${poolerSuffix.replace('-', '\\-')}$`), '')
}

function parseHost(value: string): { host: string; db: string } | null {
  const trimmed = value.trim().replace(/^["']|["']$/g, '')
  if (!trimmed || trimmed === '""' || trimmed === "''") return null
  try {
    const u = new URL(trimmed.replace(/^postgresql:/, 'postgres:'))
    return {
      host: u.hostname,
      db: decodeURIComponent(u.pathname.replace(/^\//, '')),
    }
  } catch {
    return null
  }
}

const rows: Array<{
  vercelEnvironment: string
  variables: Array<{ name: string; host: string; db: string; matchesTarget: boolean; matchesTargetFamily: boolean }>
}> = []

for (const vercelEnvironment of envNames) {
  const tmp = path.join(os.tmpdir(), `seham-vercel-env-${vercelEnvironment}-${Date.now()}.env`)
  try {
    execSync(`vercel env pull "${tmp}" --environment=${vercelEnvironment} --yes`, {
      cwd: backendRoot,
      stdio: 'pipe',
      env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
    })
  } catch (e) {
    rows.push({ vercelEnvironment, variables: [] })
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
    continue
  }

  const text = fs.readFileSync(tmp, 'utf8')
  fs.unlinkSync(tmp)

  const variables: (typeof rows)[0]['variables'] = []
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 0) continue
    const name = line.slice(0, eq)
    if (!(keys as readonly string[]).includes(name)) continue
    const parsed = parseHost(line.slice(eq + 1))
    if (!parsed) {
      variables.push({
        name,
        host: '(unparseable)',
        db: '',
        matchesTarget: false,
        matchesTargetFamily: false,
      })
      continue
    }
    variables.push({
      name,
      host: parsed.host,
      db: parsed.db,
      matchesTarget: parsed.host === targetHost,
      matchesTargetFamily: hostFamily(parsed.host) === hostFamily(targetHost),
    })
  }
  rows.push({ vercelEnvironment, variables })
}

console.log(
  JSON.stringify(
    {
      targetEndpointHost: targetHost,
      targetHostFamily: hostFamily(targetHost),
      vercelProject: 'm7madi8s-projects/sehamlatino',
      environments: rows,
    },
    null,
    2,
  ),
)