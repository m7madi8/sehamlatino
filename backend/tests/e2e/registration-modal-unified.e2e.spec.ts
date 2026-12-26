import { expect, test, type Page } from '@playwright/test'

const e2ePort = process.env.E2E_PORT ?? '3199'

test.use({
  channel: 'chrome',
  baseURL: `http://localhost:${e2ePort}`,
})

async function waitForRegistrationBundle(page: Page) {
  await page.waitForFunction(() => Boolean(document.getElementById('seham-registration-modal')))
  await page.waitForFunction(() => Boolean((window as unknown as { SehamRegistrationCta?: { decorateAll?: () => void } }).SehamRegistrationCta))
}

async function waitForAcademyIntegration(page: Page) {
  await page.waitForFunction(() =>
    Boolean((window as unknown as { SehamAcademyIntegration?: unknown }).SehamAcademyIntegration),
  )
  await page.waitForFunction(() => Boolean(document.getElementById('seham-auth-gate')))
}

async function expectModalOpen(page: Page) {
  const dialog = page.locator('#seham-registration-modal')
  await expect(dialog).toBeVisible()
  await expect
    .poll(async () => dialog.evaluate((el) => (el as HTMLDialogElement).open))
    .toBe(true)
}

async function expectAuthGateOpen(page: Page) {
  const dialog = page.locator('#seham-auth-gate')
  await expect(dialog).toBeVisible()
  await expect
    .poll(async () => dialog.evaluate((el) => (el as HTMLDialogElement).open))
    .toBe(true)
}

async function stubSignedOut(page: Page) {
  await page.route('**/api/academy/v1/auth/me**', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  )
}

async function expectServiceContext(
  page: Page,
  triggerSelector: string,
  kind: string,
  slug: string,
) {
  const trigger = page.locator(triggerSelector).first()
  await expect(trigger).toHaveAttribute('data-seham-registration-open', '')
  await expect(trigger).toHaveAttribute('data-service-kind', kind)
  await expect(trigger).toHaveAttribute('data-service-slug', slug)
}

test.describe('Unified registration modal', () => {
  test('AR: header, hero, online course, coaching, self-training, register, sidebar', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await page.route('**/api/academy/v1/registration-eligibility**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ eligible: true }),
      }),
    )

    // Header → account sign-in (not service registration form)
    await page.goto('/index.html')
    await waitForRegistrationBundle(page)
    await stubSignedOut(page)
    await waitForAcademyIntegration(page)
    const headerCta = page.locator('header .head-cta').first()
    await expect(headerCta).not.toHaveAttribute('data-seham-registration-open', '')
    await headerCta.click()
    await expectAuthGateOpen(page)
    await page.locator('#seham-auth-gate').evaluate((el) => (el as HTMLDialogElement).close())

    const heroCheckout = page.locator('a.academy-btn--solid[href*="checkout"]').first()
    await expect(heroCheckout).not.toHaveAttribute('data-seham-registration-open', '')
    await heroCheckout.click()
    await expectAuthGateOpen(page)
    await page.locator('#seham-auth-gate').evaluate((el) => (el as HTMLDialogElement).close())

    // Online course page → direct purchase (auth gate), not service registration
    await page.goto('/online-course.html')
    await waitForRegistrationBundle(page)
    await waitForAcademyIntegration(page)
    await stubSignedOut(page)
    const courseCta = page.locator('a.course-cta[href*="checkout"]').first()
    await expect(courseCta).not.toHaveAttribute('data-seham-registration-open', '')
    await courseCta.click()
    await expectAuthGateOpen(page)
    await page.locator('#seham-auth-gate').evaluate((el) => (el as HTMLDialogElement).close())

    // Coaching pack
    await page.goto('/coaching.html')
    await waitForRegistrationBundle(page)
    await page.locator('#packages-women .coach-packages-register').first().click()
    await expectModalOpen(page)
    await expect(page.locator('#srm-packages-list .srm-package')).toHaveCount(3)
    await page.locator('#srm-packages-list .srm-package[data-slug="lady-style-pack-5"]').click()
    await expect(page.locator('#srm-packages-list .srm-package.is-selected[data-slug="lady-style-pack-5"]')).toHaveCount(1)

    // Self-training page button
    await page.goto('/self-training.html')
    await waitForRegistrationBundle(page)
    await expectServiceContext(
      page,
      'button.registration-modal-cta',
      'studio_offering',
      'self-development',
    )
    await page.locator('button.registration-modal-cta').click()
    await expectModalOpen(page)

    // Register page (in-person studio)
    await page.goto('/register.html')
    await waitForRegistrationBundle(page)
    await expectServiceContext(
      page,
      'button.registration-modal-cta',
      'studio_offering',
      'bachata-lady-style-in-person',
    )
    await page.locator('button.registration-modal-cta').click()
    await expectModalOpen(page)

    // Mobile menu CTA → Hyp checkout journey (not service registration)
    await page.goto('/classes.html')
    await waitForRegistrationBundle(page)
    await waitForAcademyIntegration(page)
    await stubSignedOut(page)
    const menuBtn = page.locator('button.sl-menu__open, .sl-menu-toggle, [aria-controls*="menu"]').first()
    if ((await menuBtn.count()) > 0) {
      await menuBtn.click()
    }
    const sidebarCta = page.locator('a.sl-menu__cta[href*="checkout"]').first()
    await expect(sidebarCta).not.toHaveAttribute('data-seham-registration-open', '')
    await sidebarCta.click({ force: true })
    await expectAuthGateOpen(page)

    expect(errors, `uncaught errors: ${errors.join('; ')}`).toEqual([])
  })

  test('AR: form validation and mocked successful submit', async ({ page }) => {
    await page.goto('/register.html')
    await waitForRegistrationBundle(page)
    await page.locator('button.registration-modal-cta').click()
    await expectModalOpen(page)

    await page.locator('#seham-registration-modal .srm-submit').click()
    const dialog = page.locator('#seham-registration-modal')
    await expect(dialog.locator('input[name="fullName"]:invalid')).toHaveCount(1)

    let submitCount = 0
    await page.route('**/api/academy/v1/registration-requests', async (route) => {
      submitCount += 1
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'reg-test-1', status: 'pending_review' }),
      })
    })

    await dialog.locator('input[name="fullName"]').fill('Test User')
    await dialog.locator('input[name="email"]').fill('test@example.test')
    await dialog.locator('input[name="phone"]').fill('501234567')
    await dialog.locator('input[name="location"]').fill('Haifa')
    await dialog.locator('select[name="gender"]').selectOption('female')
    await dialog.locator('.srm-submit').click()
    await expect(dialog.locator('#srm-status')).toContainText(/استلمنا طلبك/)
    expect(submitCount).toBe(1)

    await dialog.locator('[data-srm-close]').click()
    await page.locator('button.registration-modal-cta').click()
    await expectModalOpen(page)
  })

  test('EN: representative CTAs open modal with correct context', async ({ page }) => {
    await page.goto('/en/index.html', { waitUntil: 'domcontentloaded' })
    await waitForRegistrationBundle(page)
    await stubSignedOut(page)
    await waitForAcademyIntegration(page)
    await page.locator('header .head-cta').click()
    await expectAuthGateOpen(page)
    await page.locator('#seham-auth-gate').evaluate((el) => (el as HTMLDialogElement).close())

    await page.goto('/en/online-course.html')
    await waitForRegistrationBundle(page)
    await waitForAcademyIntegration(page)
    await stubSignedOut(page)
    await page.locator('a.course-cta[href*="checkout"]').first().click()
    await expectAuthGateOpen(page)

    await page.goto('/en/coaching.html')
    await waitForRegistrationBundle(page)
    await page.locator('.coach-packages-register').first().click()
    await expectModalOpen(page)
    await page.locator('#srm-packages-list .srm-package[data-slug="lady-style-single"]').click()
  })

  test('EN: step 2 modal is centered and visible on desktop (1280×900)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/en/coaching.html')
    await waitForRegistrationBundle(page)
    await page.locator('.coach-packages-register').first().click()
    await expectModalOpen(page)
    const dialog = page.locator('#seham-registration-modal')
    await dialog.locator('#srm-packages-list .srm-package[data-slug="lady-style-single"]').click()
    await dialog.locator('[data-srm-next]').click()
    await dialog.locator('input[name="fullName"]').fill('Desktop Modal')
    await dialog.locator('input[name="email"]').fill('desktop-modal@example.test')
    await dialog.locator('input[name="phone"]').fill('501234567')
    await dialog.locator('input[name="location"]').fill('Haifa')
    await dialog.locator('select[name="gender"]').selectOption('female')
    await dialog.locator('[data-srm-next]').click()
    await expect(dialog.locator('form.srm-inner')).toHaveAttribute('data-srm-step', '2')
    const box = await dialog.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.width).toBeGreaterThan(200)
    expect(box!.height).toBeGreaterThan(200)
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280 + 1)
    expect(box!.y + box!.height).toBeLessThanOrEqual(900 + 1)
    await expect(dialog.locator('#srm-submit-btn')).toBeVisible()
  })

  test('AR: API failure shows localized message (no silent fail)', async ({ page }) => {
    await page.route('**/api/academy/v1/registration-requests', (route) => route.abort('failed'))
    await page.goto('/register.html')
    await waitForRegistrationBundle(page)
    await page.locator('button.registration-modal-cta').click()
    const dialog = page.locator('#seham-registration-modal')
    await dialog.locator('input[name="fullName"]').fill('Test User')
    await dialog.locator('input[name="email"]').fill('test@example.test')
    await dialog.locator('input[name="phone"]').fill('501234567')
    await dialog.locator('input[name="location"]').fill('Haifa')
    await dialog.locator('select[name="gender"]').selectOption('female')
    await dialog.locator('.srm-submit').click()
    await expect(dialog.locator('#srm-status')).toContainText(/غير متاح|تعذّر/)
  })
})