import path from 'node:path'

import { test } from '@playwright/test'

const viewports = [320, 375, 390, 430, 768, 1024, 1440, 1920] as const

const pages = [
  { name: 'home-ar', url: '/index.html' },
  { name: 'account-en', url: '/en/account.html' },
  { name: 'library-ar', url: '/library.html' },
  { name: 'lesson-en', url: '/en/lesson.html' },
  { name: 'checkout-ar', url: '/checkout.html' },
  { name: 'courses-ar', url: '/courses.html' },
  { name: 'courses-en', url: '/en/courses.html' },
] as const

test.describe('Full-stack visual regression (integration pages)', () => {
  for (const pg of pages) {
    for (const width of viewports) {
      test(`${pg.name} @ ${width}px`, async ({ page, baseURL }) => {
        await page.setViewportSize({ width, height: Math.min(900, Math.round(width * 1.6)) })
        await page.goto(`${baseURL}${pg.url}`)
        await page.waitForLoadState('networkidle')
        await page.screenshot({
          path: path.join('test-results', 'fullstack', 'visual', `${pg.name}-${width}.png`),
          fullPage: true,
        })
      })
    }
  }
})