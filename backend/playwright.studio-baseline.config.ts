import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig, devices } from '@playwright/test'

const backendRoot = path.dirname(fileURLToPath(import.meta.url))
const phase0Dir = path.resolve(backendRoot, '../docs/nextjs-migration/phase0')
const port = process.env.PHASE0_STATIC_PORT ?? '3333'
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: path.join(backendRoot, 'tests/studio-baseline'),
  testMatch: 'studio-baseline.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: path.join(phase0Dir, 'playwright-output'),
  use: {
    baseURL,
    ...devices['Desktop Chrome'],
    channel: 'chrome',
  },
  webServer: {
    command: `npx tsx "${path.join(phase0Dir, 'static-server.mts')}"`,
    cwd: backendRoot,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      ...process.env,
      PHASE0_STATIC_PORT: port,
    },
  },
})