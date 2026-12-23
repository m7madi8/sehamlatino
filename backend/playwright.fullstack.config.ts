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
  use: {
    baseURL: siteURL,
    trace: 'retain-on-failure',
    screenshot: 'on',
  },
  // Use installed Google Chrome locally (Playwright-bundled Chromium may be absent on some dev machines).
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
  webServer: [
    {
      command: 'npx tsx scripts/e2e-fullstack-backend-server.mts',
      url: `${backendURL}/api/health`,
      reuseExistingServer: false,
      timeout: 600_000,
      env: {
        ...process.env,
        E2E_PORT,
        SERVER_URL: backendURL,
        FRONTEND_URL: siteURL,
        VERCEL_ENV: 'local',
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