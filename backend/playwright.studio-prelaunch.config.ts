import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig, devices } from '@playwright/test'

const backendRoot = path.dirname(fileURLToPath(import.meta.url))
const port = process.env.STUDIO_VISUAL_PORT ?? '3070'
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: path.join(backendRoot, 'tests/studio-prelaunch'),
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL,
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: `npm run build && npx next start -p ${port}`,
    cwd: backendRoot,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 300_000,
    env: { ...process.env, NODE_OPTIONS: '--no-deprecation' },
  },
})