import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.SUBMIT_CYCLE_URL ?? 'http://localhost:3000'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /registration-submit-cycle\.e2e\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL,
    channel: 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
  ],
})
