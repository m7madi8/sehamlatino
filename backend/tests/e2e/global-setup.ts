import { execSync } from 'node:child_process'
import path from 'node:path'

export default async function globalSetup(): Promise<void> {
  const backendRoot = path.resolve(import.meta.dirname, '../..')
  const env = { ...process.env, cwd: backendRoot }
  console.log('[e2e globalSetup] Preparing isolated database and build…')
  execSync('npx tsx scripts/e2e-db-prepare.mts', { cwd: backendRoot, stdio: 'inherit', env })
  const e2eEnv = { ...env, ...(await loadE2eEnv(backendRoot)) }
  const shell = process.platform === 'win32' ? 'cmd.exe' : '/bin/sh'
  execSync('echo y | npm run payload -- migrate:fresh', {
    cwd: backendRoot,
    stdio: 'inherit',
    env: e2eEnv,
    shell,
  })
  execSync('npm run seed:catalog', { cwd: backendRoot, stdio: 'inherit', env: e2eEnv, shell })
  execSync('npm run seed:gifts', { cwd: backendRoot, stdio: 'inherit', env: e2eEnv, shell })
  execSync('npm run build', { cwd: backendRoot, stdio: 'inherit', env: e2eEnv, shell })
}

async function loadE2eEnv(backendRoot: string): Promise<Record<string, string>> {
  const fs = await import('node:fs')
  const dotenv = await import('dotenv')
  const p = path.join(backendRoot, 'e2e.env')
  if (!fs.existsSync(p)) return {}
  const parsed = dotenv.parse(fs.readFileSync(p))
  return parsed
}