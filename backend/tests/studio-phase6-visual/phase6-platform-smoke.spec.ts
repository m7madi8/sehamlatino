import { test, expect } from '@playwright/test'

test('Academy API catalog still responds', async ({ request }) => {
  const res = await request.get('/api/academy/v1/courses')
  expect(res.status()).toBeLessThan(500)
  expect(res.ok()).toBe(true)
})

test('Payload admin route reachable', async ({ request }) => {
  const res = await request.get('/admin', { maxRedirects: 5 })
  expect(res.status()).toBeLessThan(500)
  expect(res.status()).not.toBe(404)
})

test('Academy OS login shell reachable', async ({ request }) => {
  const res = await request.get('/os/login')
  expect(res.status()).toBe(200)
})