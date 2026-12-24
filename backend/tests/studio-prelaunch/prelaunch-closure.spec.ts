import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const studioRoot = path.resolve(__dirname, '../../../seham-studio')

const MIGRATED_PATHS = [
  '/',
  '/index.html',
  '/about.html',
  '/online-course.html',
  '/courses.html',
  '/classes.html',
  '/coaching.html',
  '/self-training.html',
  '/faq.html',
  '/contact.html',
  '/videos.html',
  '/privacy.html',
  '/accessibility.html',
  '/account.html',
  '/library.html',
  '/lesson.html',
  '/register.html',
  '/checkout.html',
  '/gift.html',
  '/redeem-gift.html',
  '/en/',
  '/en/index.html',
  '/en/about.html',
  '/en/online-course.html',
  '/en/courses.html',
  '/en/classes.html',
  '/en/coaching.html',
  '/en/self-training.html',
  '/en/faq.html',
  '/en/contact.html',
  '/en/videos.html',
  '/en/privacy.html',
  '/en/accessibility.html',
  '/en/account.html',
  '/en/library.html',
  '/en/lesson.html',
  '/en/register.html',
  '/en/checkout.html',
  '/en/gift.html',
  '/en/redeem-gift.html',
] as const

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

test('membership AR redirects with ?membership=open', async ({ request }) => {
  const chain = await request.get('/membership.html', { maxRedirects: 5 })
  expect(chain.ok()).toBe(true)
  expect(chain.url()).toMatch(/membership=open/)
  expect(new URL(chain.url()).pathname).toMatch(/\/(index\.html)?$/)
})

test('membership EN redirects to /en/ with ?membership=open', async ({ request }) => {
  const chain = await request.get('/en/membership.html', { maxRedirects: 5 })
  expect(chain.ok()).toBe(true)
  expect(chain.url()).toContain('membership=open')
  expect(new URL(chain.url()).pathname).toMatch(/\/en(\/index\.html)?$/)
})

test('gift AR stub points to home gift section', async ({ request }) => {
  const res = await request.get('/gift.html')
  expect(res.ok()).toBe(true)
  const body = await res.text()
  expect(body).toMatch(/index\.html#gift/)
})

test('gift EN stub points to home gift section', async ({ request }) => {
  const res = await request.get('/en/gift.html')
  expect(res.ok()).toBe(true)
  const body = await res.text()
  expect(body).toMatch(/index\.html#gift/)
})

test('/404.html returns 404 and matches source SHA-256', async ({ request }) => {
  const res = await request.get('/404.html')
  expect(res.status()).toBe(404)
  const body = await res.body()
  expect(sha256(Buffer.from(body))).toBe(sha256(fs.readFileSync(path.join(studioRoot, '404.html'))))
  expect(body.toString('utf8')).toContain('page-404')
})

test('unknown .html returns 404 studio page', async ({ request }) => {
  const res = await request.get('/prelaunch-missing-page-zz.html')
  expect(res.status()).toBe(404)
  expect((await res.text()).includes('page-404')).toBe(true)
})

test('unknown path and missing asset return 404 studio page', async ({ request }) => {
  for (const path of ['/prelaunch-missing-path-zz', '/img/prelaunch-missing-asset-zz.png']) {
    const res = await request.get(path)
    expect(res.status(), path).toBe(404)
    expect((await res.text()).includes('page-404'), path).toBe(true)
  }
})

for (const p of MIGRATED_PATHS) {
  test(`HTTP 200 ${p}`, async ({ request }) => {
    const res = await request.get(p)
    expect(res.status()).toBe(200)
  })
}

test('platform smoke', async ({ request }) => {
  expect((await request.get('/api/academy/v1/courses')).ok()).toBe(true)
  expect((await request.get('/admin', { maxRedirects: 3 })).status()).not.toBe(404)
  expect((await request.get('/os/login')).status()).toBe(200)
})