import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig, devices } from '@playwright/test'

const backendRoot = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(backendRoot, '..')
const port = process.env.STUDIO_VISUAL_PORT ?? '3040'
const staticPort = process.env.PHASE0_STATIC_PORT ?? '3333'
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: path.join(backendRoot, 'tests/studio-phase5-visual'),
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: [['list']],
  outputDir: path.join(backendRoot, '../docs/nextjs-migration/phase5/playwright-output'),
  use: {
    baseURL,
    ...devices['Desktop Chrome'],
    channel: 'chrome',
  },
  webServer: [
    {
      command: `npm run studio:phase0-static`,
      cwd: backendRoot,
      url: `http://127.0.0.1:${staticPort}/`,
      reuseExistingServer: true,
      timeout: 60_000,
      env: { ...process.env, PHASE0_STATIC_PORT: staticPort },
    },
    {
      command: `npm run build && npx next start -p ${port}`,
      cwd: backendRoot,
      url: `${baseURL}/`,
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        ...process.env,
        NODE_OPTIONS: '--no-deprecation',
      },
    },
  ],
})