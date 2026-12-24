/**
 * Verifies production PDF dependencies are installable and traced for Vercel (no deploy).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(backendRoot, 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>
}

const required = ['@sparticuz/chromium', 'playwright-core'] as const
const errors: string[] = []

for (const name of required) {
  if (!pkg.dependencies?.[name]) {
    errors.push(`Missing production dependency: ${name}`)
  }
  const resolved = path.join(backendRoot, 'node_modules', name, 'package.json')
  if (!fs.existsSync(resolved)) {
    errors.push(`node_modules missing: ${name}`)
  }
}

const nextConfig = fs.readFileSync(path.join(backendRoot, 'next.config.ts'), 'utf8')
if (!nextConfig.includes('@sparticuz/chromium')) {
  errors.push('next.config.ts should externalize/trace @sparticuz/chromium')
}

if (errors.length) {
  console.error(JSON.stringify({ ok: false, errors }, null, 2))
  process.exit(1)
}

console.log(JSON.stringify({ ok: true, productionPdfDeps: required }, null, 2))