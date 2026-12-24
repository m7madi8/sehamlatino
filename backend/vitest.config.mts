import path from 'node:path'
import { fileURLToPath } from 'node:url'

import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

const backendRoot = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [tsconfigPaths({ root: backendRoot }), react()],
  resolve: {
    alias: {
      '@': path.resolve(backendRoot, './src'),
      '@payload-config': path.resolve(backendRoot, './src/payload.config.ts'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/int/**/*.int.spec.ts', 'tests/unit/**/*.spec.ts'],
  fileParallelism: false,
    hookTimeout: 120000,
    testTimeout: 30000,
  },
})
