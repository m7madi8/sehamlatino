import { expect, test, type Page } from '@playwright/test'

const e2ePort = process.env.E2E_PORT ?? '3199'

test.use({
  channel: 'chrome',
  baseURL: `http://localhost:${e2ePort}`,
})

async function waitForAcademy(page: Page) {
  await page.waitForFunction(() =>
    Boolean((window as unknown as { SehamAcademyIntegration?: unknown }).SehamAcademyIntegration),
  )
  await page.waitForFunction(() => Boolean((window as unknown as { SehamRegistrationCta?: unknown }).SehamRegistrationCta))
}

async function stubSignedOut(page: Page) {
  await page.route('**/api/academy/v1/auth/me**', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  )
}

async function expectAuthGate(page: Page) {
  const dialog = page.locator('#seham-auth-gate')
  await expect(dialog).toBeVisible()
}

const PURCHASE_CTAS = [
  {
    name: 'AR homepage academy enroll',
    path: '/index.html',
    selector: 'a.academy-btn--solid[href*="checkout"]',
  },
  {
    name: 'EN homepage academy enroll',
    path: '/en/index.html',
    selector: 'a.academy-btn--solid[href*="checkout"]',
  },
  {
    name: 'AR online course review purchase',
    path: '/online-course.html',
    selector: 'a.course-cta[href*="checkout"]',
  },
  {
    name: 'EN online course review purchase',
    path: '/en/online-course.html',
    selector: 'a.course-cta[href*="checkout"]',
  },
  {
    name: 'AR mobile menu register',
    path: '/classes.html',
    selector: 'a.sl-menu__cta[href*="checkout"]',
    openMenu: true,
  },
]

for (const cta of PURCHASE_CTAS) {
  test(`${cta.name}: signed-out opens auth gate (not registration modal)`, async ({ page }) => {
    await stubSignedOut(page)
    await page.goto(cta.path, { waitUntil: 'domcontentloaded' })
    await waitForAcademy(page)
    const link = page.locator(cta.selector).first()
    await expect(link).toBeVisible()
    await expect(link).not.toHaveAttribute('data-seham-registration-open', '')
    if (cta.openMenu) {
      const menuBtn = page.locator('button.sl-menu__open, .sl-menu-toggle, [aria-controls*="menu"]').first()
      if ((await menuBtn.count()) > 0) await menuBtn.click()
    }
    await link.click({ force: Boolean(cta.openMenu) })
    await expectAuthGate(page)
    await expect(page.locator('#seham-registration-modal')).not.toBeVisible()
    const intent = await page.evaluate(() => sessionStorage.getItem('seham.purchase.intent'))
    expect(intent || '').toContain('checkout.html')
    expect(intent || '').toContain('bachata-lady-style')
  })
}

test('AR checkout page hydrates commerce UI (no registration modal on load)', async ({ page }) => {
  await page.route('**/api/academy/v1/auth/me**', async (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student: { id: 1, email: 'buyer@example.test', firstName: 'Test', lastName: 'Buyer' },
      }),
    }),
  )
  await page.route('**/api/academy/v1/courses/bachata-lady-style**', async (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        course: {
          slug: 'bachata-lady-style',
          title: 'Lady Style',
          status: 'published',
          displayPrices: [{ currency: 'ILS', displayAmount: '₪335' }],
        },
      }),
    }),
  )
  await page.route('**/api/academy/v1/me/courses/bachata-lady-style**', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"not_found"}' }),
  )
  await page.goto('/checkout.html', { waitUntil: 'domcontentloaded' })
  await waitForAcademy(page)
  await expect(page.locator('#seham-registration-modal')).not.toBeVisible()
  await expect(page.locator('[data-academy-checkout-submit]')).toBeVisible()
  await expect(page.locator('body.page-checkout')).toHaveClass(/is-auth-ready/)
})