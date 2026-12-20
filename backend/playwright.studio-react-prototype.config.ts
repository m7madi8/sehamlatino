import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig, devices } from '@playwright/test'

const backendRoot = path.dirname(fileURLToPath(import.meta.url))
const port = process.env.STUDIO_REACT_PORT ?? '3080'
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: path.join(backendRoot, 'tests/studio-react-prototype'),
  testMatch: '**/*pixel-compare.spec.ts',
  fullyParallel: true,
  workers: 1,
  retries: 2,
  timeout: 120_000,
  reporter: [['list']],
  use: {
    baseURL,
    ...devices['Desktop Chrome'],
    deviceScaleFactor: 1,
  },
  webServer: {
    command: `npm run build && npx next start -p ${port}`,
    cwd: backendRoot,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 420_000,
    env: { ...process.env, NODE_OPTIONS: '--no-deprecation', PORT: port },
  },
})