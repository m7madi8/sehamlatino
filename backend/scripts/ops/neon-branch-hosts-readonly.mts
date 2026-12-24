/**
 * READ-ONLY: Neon branch endpoint hostnames (no credentials in output).
 * Requires authenticated `neon` CLI and NODE_OPTIONS=--use-system-ca if needed.
 */
import { execSync } from 'node:child_process'

const PROJECT_ID = 'autumn-glitter-07142316'
const branches = ['production', 'development', 'staging'] as const
const targetDirect = 'ep-sparkling-butterfly-bgy1mfbs.c-9.eu-central-1.aws.neon.tech'

function hostFromConnectionString(stdout: string): string | null {
  const line = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('postgres'))
  if (!line) return null
  try {
    const u = new URL(line.replace(/^postgresql:/, 'postgres:'))
    return u.hostname
  } catch {
    return null
  }
}

function directFamily(poolerHost: string): string {
  return poolerHost.replace(/-pooler\.c-/, '.c-')
}

const rows: Array<{ branch: string; poolerHost: string | null; directHostFamily: string | null; matchesTarget: boolean }> =
  []

for (const branch of branches) {
  let pooledOut = ''
  try {
    pooledOut = execSync(`neon connection-string ${branch} --project-id ${PROJECT_ID} --pooled`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
    })
  } catch {
    rows.push({ branch, poolerHost: null, directHostFamily: null, matchesTarget: false })
    continue
  }
  const poolerHost = hostFromConnectionString(pooledOut)
  const directHostFamily = poolerHost ? directFamily(poolerHost) : null
  rows.push({
    branch,
    poolerHost,
    directHostFamily,
    matchesTarget: directHostFamily === targetDirect,
  })
}

console.log(JSON.stringify({ targetDirectHost: targetDirect, neonProjectId: PROJECT_ID, branches: rows }, null, 2))