import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { parse as parseEnv } from 'dotenv'

const backendRoot = path.resolve(import.meta.dirname, '..')

export async function runE2eBootstrap(): Promise<void> {
  const e2eEnvPath = path.join(backendRoot, 'e2e.env')
  if (!fs.existsSync(e2eEnvPath)) {
    throw new Error('[e2e bootstrap] Missing e2e.env — run: npm run e2e:prepare')
  }

  const parsed = parseEnv(fs.readFileSync(e2eEnvPath))
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...parsed,
    // Next production build must not see Vercel production while APP_ENV=test.
    VERCEL_ENV: 'local',
  }
  delete env.VERCEL

  console.log('[e2e bootstrap] Preparing isolated database and build…')
  execSync('npx tsx scripts/e2e-db-prepare.mts', {
    cwd: backendRoot,
    stdio: 'inherit',
    env,
  })

  const shell = process.platform === 'win32' ? 'cmd.exe' : '/bin/sh'
  execSync('echo y | npm run payload -- migrate:fresh', {
    cwd: backendRoot,
    stdio: 'inherit',
    env,
    shell,
  })
  execSync('npm run seed:catalog', { cwd: backendRoot, stdio: 'inherit', env, shell })
  execSync('npm run seed:gifts', { cwd: backendRoot, stdio: 'inherit', env, shell })
  execSync('npm run build', { cwd: backendRoot, stdio: 'inherit', env, shell })
}