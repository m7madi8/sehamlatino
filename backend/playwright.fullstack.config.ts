import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { config as loadEnv } from 'dotenv'
import { defineConfig, devices } from '@playwright/test'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
loadEnv({ path: path.join(__dirname, 'e2e.env'), override: true })
process.env.PLAYWRIGHT_TEST = '1'

const E2E_PORT = process.env.E2E_PORT ?? '3199'
const FULLSTACK_PORT = process.env.FULLSTACK_PORT ?? '3200'
const backendURL = process.env.SERVER_URL ?? `http://127.0.0.1:${E2E_PORT}`
const siteURL = `http://127.0.0.1:${FULLSTACK_PORT}`

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /fullstack-.*\.e2e\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: './test-results/playwright-fullstack',
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL: siteURL,
    trace: 'retain-on-failure',
    screenshot: 'on',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }],
  webServer: [
    {
      command: 'npx tsx scripts/e2e-web-server.mts',
      url: `${backendURL}/api/ready`,
      reuseExistingServer: false,
      timeout: 300_000,
      env: {
        ...process.env,
        E2E_PORT,
        SERVER_URL: backendURL,
        FRONTEND_URL: siteURL,
      },
    },
    {
      command: `npx tsx scripts/fullstack-static-proxy.mts`,
      url: siteURL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        FULLSTACK_PORT,
        BACKEND_URL: backendURL,
      },
    },
  ],
})