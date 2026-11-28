import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { config as loadEnv } from 'dotenv'

const backendRoot = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const e2eEnvPath = path.join(backendRoot, 'e2e.env')

export function loadE2eEnvIfPresent(): void {
  if (fs.existsSync(e2eEnvPath)) {
    loadEnv({ path: e2eEnvPath, override: true })
  }
}