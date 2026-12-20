import { test, expect } from '@playwright/test'

test('Academy API health', async ({ request }) => {
  const res = await request.get('/api/academy/v1/courses')
  expect(res.ok()).toBe(true)
})

test('Gifts catalog (read-only)', async ({ request }) => {
  const res = await request.get('/api/academy/v1/gifts')
  expect(res.status()).toBeLessThan(500)
})

test('Payload admin reachable', async ({ request }) => {
  const res = await request.get('/admin', { maxRedirects: 5 })
  expect(res.status()).not.toBe(404)
})

test('Academy OS login', async ({ request }) => {
  expect((await request.get('/os/login')).status()).toBe(200)
})