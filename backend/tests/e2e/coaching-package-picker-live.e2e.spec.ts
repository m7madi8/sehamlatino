import { expect, test } from '@playwright/test'

const backendURL = (process.env.LIVE_BACKEND_URL ?? 'http://localhost:3000').replace(/\/$/, '')

test.describe('Coaching packages — Live Server integration', () => {
  test('modal package selection and registration POST body', async ({ page, baseURL }) => {
    const slugChecks = ['lady-style-single', 'lady-style-pack-5', 'lady-style-pack-10'] as const
    let lastPost: Record<string, unknown> | null = null

    page.on('request', (req) => {
      if (req.method() !== 'POST') return
      if (!req.url().includes('/api/academy/v1/registration-requests')) return
      try {
        lastPost = req.postDataJSON() as Record<string, unknown>
      } catch {
        lastPost = null
      }
    })

    await page.goto('/coaching.html', { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => Boolean(document.getElementById('seham-registration-modal')))

    await page.locator('#packages-women .coach-packages-register').first().click()
    const dialog = page.locator('#seham-registration-modal')
    await expect(dialog).toBeVisible()
    await expect(page.locator('#srm-packages-list .srm-package')).toHaveCount(3)

    for (const slug of slugChecks) {
      await page.locator(`#srm-packages-list .srm-package[data-slug="${slug}"]`).click()
      await expect(
        page.locator(`#srm-packages-list .srm-package.is-selected[data-slug="${slug}"]`),
      ).toHaveCount(1)
      await expect(dialog.locator('#srm-service')).toContainText(/.+/)
    }

    await dialog.locator('input[name="fullName"]').fill('Live Test User')
    await dialog.locator('input[name="email"]').fill(`live-pkg-${Date.now()}@example.test`)
    await dialog.locator('input[name="phone"]').fill('501234567')
    await dialog.locator('input[name="location"]').fill('Haifa')
    await dialog.locator('select[name="gender"]').selectOption('female')

    await page.locator('#srm-packages-list .srm-package[data-slug="lady-style-pack-10"]').click()
    await dialog.locator('.srm-submit').click()

    await expect
      .poll(() => lastPost, { timeout: 15_000 })
      .toMatchObject({
        serviceKind: 'private_lesson_offering',
        serviceSlug: 'lady-style-pack-10',
      })

    const status = page.locator('#srm-status')
    await expect(status).toBeVisible({ timeout: 15_000 })
    const statusText = await status.textContent()
    expect(statusText).toBeTruthy()

    test.info().annotations.push({
      type: 'live',
      description: `studio=${baseURL} backend=${backendURL} post=${JSON.stringify(lastPost)} status=${statusText}`,
    })
  })
})