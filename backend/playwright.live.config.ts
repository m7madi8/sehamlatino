import { defineConfig, devices } from '@playwright/test'

const studioURL = process.env.LIVE_STUDIO_URL ?? 'http://127.0.0.1:5500'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /coaching-package-picker-live\.e2e\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: studioURL,
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
})