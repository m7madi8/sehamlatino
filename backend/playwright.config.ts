import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { config as loadEnv } from 'dotenv'
import { defineConfig, devices } from '@playwright/test'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
loadEnv({ path: path.join(__dirname, 'e2e.env'), override: true })
process.env.PLAYWRIGHT_TEST = '1'

const E2E_PORT = process.env.E2E_PORT ?? '3199'
const baseURL = process.env.SERVER_URL ?? `http://127.0.0.1:${E2E_PORT}`

/** Stale dev servers on :3000 caused academy 404s when reuseExistingServer was true. */
export default defineConfig({
  testDir: './tests/e2e',
  testIgnore: [/fullstack-.*\.e2e\.spec\.ts/],
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  outputDir: './test-results/playwright',
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'on',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: 'chromium' },
    },
  ],
  webServer: {
    command: 'npx tsx scripts/e2e-web-server.mts',
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      ...process.env,
      E2E_PORT,
      SERVER_URL: baseURL,
      FRONTEND_URL: process.env.FRONTEND_URL ?? baseURL,
    },
  },
})