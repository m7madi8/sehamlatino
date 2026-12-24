import { defineConfig, devices } from '@playwright/test'

const prodURL = process.env.PRODUCTION_SITE_URL ?? 'https://www.sehamlatino.co'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch:
    /production-(registration-(readiness|submit-all)|prelaunch-audit|api-ssl-probe)\.e2e\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  reporter: [['list']],
  use: {
    baseURL: prodURL,
    channel: 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
})