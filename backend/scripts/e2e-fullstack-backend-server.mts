/**
 * Fullstack Playwright backend webServer entry: bootstrap (DB + build) then `next start`.
 * Playwright plugin setup runs before globalSetup, so bootstrap belongs here for fullstack runs.
 */
import { spawn } from 'node:child_process'
import { config as loadEnv } from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'

import { runE2eBootstrap } from './e2e-bootstrap-core.ts'
import { assertPortFree } from './e2e-port.ts'

const backendRoot = path.resolve(import.meta.dirname, '..')
const e2eEnvPath = path.join(backendRoot, 'e2e.env')

if (!fs.existsSync(e2eEnvPath)) {
  console.error('[e2e] Missing e2e.env — run: npm run e2e:prepare')
  process.exit(1)
}

const frontendUrlFromRunner = process.env.FRONTEND_URL
loadEnv({ path: e2eEnvPath, override: true })
if (frontendUrlFromRunner) {
  process.env.FRONTEND_URL = frontendUrlFromRunner
}

const port = process.env.E2E_PORT ?? '3199'
const host = '127.0.0.1'
const baseUrl = process.env.SERVER_URL ?? `http://${host}:${port}`

await assertPortFree(host, Number(port), 'E2E backend')

await runE2eBootstrap()

const env: NodeJS.ProcessEnv = {
  ...process.env,
  PORT: port,
  SERVER_URL: baseUrl,
  FRONTEND_URL: process.env.FRONTEND_URL ?? baseUrl,
  VERCEL_ENV: 'local',
}
delete env.VERCEL

console.log(`[e2e] Starting production server on ${baseUrl}`)

const start = spawn('npm', ['run', 'start'], {
  cwd: backendRoot,
  env,
  stdio: 'inherit',
  shell: true,
})

const shutdown = () => {
  if (!start.killed) start.kill('SIGTERM')
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
start.on('exit', (code) => process.exit(code ?? 0))