import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runE2eBootstrap } from './e2e-bootstrap-core.ts'

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isMain) {
  await runE2eBootstrap()
}