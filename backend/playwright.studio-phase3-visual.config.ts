import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig, devices } from '@playwright/test'

const backendRoot = path.dirname(fileURLToPath(import.meta.url))
const port = process.env.STUDIO_VISUAL_PORT ?? '3025'
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: path.join(backendRoot, 'tests/studio-phase3-visual'),
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: path.join(backendRoot, '../docs/nextjs-migration/phase3/playwright-output'),
  use: {
    baseURL,
    ...devices['Desktop Chrome'],
    channel: 'chrome',
  },
  webServer: {
    command: `npm run build && npx next start -p ${port}`,
    cwd: backendRoot,
    url: `${baseURL}/about.html`,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      ...process.env,
      NODE_OPTIONS: '--no-deprecation',
    },
  },
})