/**
 * Captures Academy OS screenshots across locales and viewport widths for visual QA.
 * Run against an isolated database only.
 *
 * PowerShell:
 *   $env:OS_QA_EMAIL="..."; $env:OS_QA_PASSWORD="..."; $env:OS_QA_OUT="before"
 *   npx tsx tests/visual/os-capture.mts
 */
import fs from 'node:fs'
import path from 'node:path'

import { chromium, type Page } from '@playwright/test'

const baseURL = (process.env.OS_QA_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '')
const email = process.env.OS_QA_EMAIL ?? ''
const password = process.env.OS_QA_PASSWORD ?? ''
const label = process.env.OS_QA_OUT ?? 'after'
const widths = (process.env.OS_QA_WIDTHS ?? '1440,1024,768,390').split(',').map((w) => Number(w.trim()))
const locales = (process.env.OS_QA_LOCALES ?? 'ar,en').split(',') as ('ar' | 'en')[]
const onlyRoutes = process.env.OS_QA_ROUTES?.split(',').map((r) => r.trim())

const outRoot = path.resolve(import.meta.dirname, '..', '..', 'test-results', 'screenshots', 'academy-os-v2', label)

const staticRoutes: { name: string; path: string }[] = [
  { name: 'overview', path: '/os' },
  { name: 'students', path: '/os/students' },
  { name: 'courses', path: '/os/courses' },
  { name: 'lessons', path: '/os/lessons' },
  { name: 'enrollments', path: '/os/enrollments' },
  { name: 'learning-progress', path: '/os/learning-progress' },
  { name: 'orders', path: '/os/orders' },
  { name: 'payments', path: '/os/payments' },
  { name: 'refunds', path: '/os/refunds' },
  { name: 'gifts', path: '/os/gifts' },
  { name: 'gift-products', path: '/os/gifts/products' },
  { name: 'reports', path: '/os/reports' },
  { name: 'notifications', path: '/os/notifications' },
  { name: 'integrations', path: '/os/integrations' },
  { name: 'settings', path: '/os/settings' },
  { name: 'admins', path: '/os/admins' },
  { name: 'activity', path: '/os/activity' },
]

const detailRoutes: { name: string; list: string; pattern: RegExp }[] = [
  { name: 'student-profile', list: '/os/students', pattern: /^\/os\/students\/[^/?]+$/ },
  { name: 'course-editor', list: '/os/courses', pattern: /^\/os\/courses\/[^/?]+\/edit$/ },
  { name: 'lesson-editor', list: '/os/lessons', pattern: /^\/os\/lessons\/[^/?]+\/edit$/ },
  { name: 'order-detail', list: '/os/orders', pattern: /^\/os\/orders\/[^/?]+$/ },
  { name: 'voucher-detail', list: '/os/gifts', pattern: /^\/os\/gifts\/vouchers\/[^/?]+$/ },
]

async function firstMatchingHref(page: Page, list: string, pattern: RegExp): Promise<string | null> {
  await page.goto(`${baseURL}${list}`, { waitUntil: 'networkidle' })
  const hrefs = await page.$$eval('a[href^="/os/"]', (els) => els.map((e) => e.getAttribute('href') ?? ''))
  return hrefs.find((h) => pattern.test(h)) ?? null
}

async function overflowX(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

async function main(): Promise<void> {
  if (!email || !password) throw new Error('Set OS_QA_EMAIL and OS_QA_PASSWORD.')

  const browser = await chromium.launch()
  const report: string[] = []

  for (const locale of locales) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await context.addCookies([{ name: 'aos-locale', value: locale, url: baseURL }])
    const page = await context.newPage()

    await page.goto(`${baseURL}/os/login`, { waitUntil: 'networkidle' })
    const loginDir = path.join(outRoot, locale)
    fs.mkdirSync(loginDir, { recursive: true })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 })
      await page.screenshot({ path: path.join(loginDir, `login-${width}.png`), fullPage: true })
    }

    const res = await page.request.post(`${baseURL}/os/api/auth/login`, {
      headers: { 'Content-Type': 'application/json', origin: baseURL },
      data: { email, password },
    })
    if (!res.ok()) throw new Error(`Login failed: ${res.status()}`)

    const routes = [...staticRoutes]
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const d of detailRoutes) {
      const href = await firstMatchingHref(page, d.list, d.pattern)
      if (href) routes.push({ name: d.name, path: href })
      else report.push(`[${locale}] ${d.name}: no record available to open`)
    }

    for (const route of routes) {
      if (onlyRoutes && !onlyRoutes.includes(route.name)) continue
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 })
        const resp = await page.goto(`${baseURL}${route.path}`, { waitUntil: 'networkidle' })
        const status = resp?.status() ?? 0
        await page.evaluate('document.fonts.ready')
        await page.waitForTimeout(250)
        const overflow = await overflowX(page)
        await page.screenshot({ path: path.join(loginDir, `${route.name}-${width}.png`), fullPage: true })
        report.push(`[${locale}] ${route.name} @${width}: HTTP ${status}, horizontal overflow ${overflow}px`)
      }
    }
    await context.close()
  }

  await browser.close()
  fs.writeFileSync(path.join(outRoot, 'capture-report.txt'), report.join('\n'), 'utf8')
  console.log(report.join('\n'))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
