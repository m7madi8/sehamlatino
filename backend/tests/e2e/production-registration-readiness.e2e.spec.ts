import { expect, test, type Locator, type Page } from '@playwright/test'

const MOBILE_WIDTHS = [320, 360, 375, 390, 430] as const

const POST_RE =
  /\/api\/academy\/v1\/registration-requests(?:\?.*)?$/

async function waitForRegistrationBundle(page: Page) {
  await page.waitForFunction(() => Boolean(document.getElementById('seham-registration-modal')))
  await page.waitForFunction(() =>
    Boolean(
      (window as unknown as { SehamAcademyApi?: { submitRegistrationRequest?: unknown } })
        .SehamAcademyApi?.submitRegistrationRequest,
    ),
  )
}

async function openLadyStyleModal(page: Page) {
  await page.goto('/coaching.html')
  await waitForRegistrationBundle(page)
  const cta = page.locator('.coach-packages-register').first()
  await cta.click()
  const pkg = page.locator('#srm-packages-list .srm-package[data-slug="lady-style-single"]')
  if ((await pkg.count()) > 0) await pkg.click()
  const dialog = page.locator('#seham-registration-modal')
  await expect(dialog).toBeVisible()
  await expect
    .poll(async () => dialog.evaluate((el) => (el as HTMLDialogElement).open))
    .toBe(true)
  return dialog
}

async function fillRegistrationForm(page: Page) {
  await page.locator('input[name="fullName"]').fill('فحص إنتاج')
  await page.locator('input[name="email"]').fill('production-readiness@example.invalid')
  await page.locator('input[name="cc"]').fill('+972')
  await page.locator('input[name="phone"]').fill('501234567')
  await page.locator('input[name="location"]').fill('تل أبيب')
  await page.locator('select[name="gender"]').selectOption('female')
  await page.locator('textarea[name="notes"]').fill('ملاحظة فحص — لا تنفيذ')
  await page.locator('[data-srm-promo-code]').fill('latino5vip')
}

async function assertModalFitsViewport(dialog: Locator) {
  const box = await dialog.boundingBox()
  expect(box).not.toBeNull()
  const vp = dialog.page().viewportSize()
  expect(vp).not.toBeNull()
  if (box && vp) {
    expect(box.width).toBeLessThanOrEqual(vp.width + 1)
    expect(box.x).toBeGreaterThanOrEqual(-1)
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1)
  }
}

async function assertScrollRegion(dialog: Locator) {
  const scroll = dialog.locator('#srm-scroll')
  await expect(scroll).toBeVisible()
  const metrics = await scroll.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    overflowY: getComputedStyle(el).overflowY,
  }))
  expect(['auto', 'scroll']).toContain(metrics.overflowY)
  if (metrics.scrollHeight > metrics.clientHeight + 4) {
    await scroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    expect(await scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  }
}

async function assertSubmitReachable(dialog: Locator) {
  const submit = dialog.locator('#srm-submit-btn')
  await submit.scrollIntoViewIfNeeded()
  await expect(submit).toBeVisible()
  const box = await submit.boundingBox()
  const vp = dialog.page().viewportSize()
  if (box && vp) {
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 2)
  }
}

async function assertInputFont16(dialog: Locator) {
  const fontSize = await dialog.locator('input[name="fullName"]').evaluate((el) =>
    parseFloat(getComputedStyle(el).fontSize),
  )
  expect(fontSize).toBeGreaterThanOrEqual(16)
}

test.describe('Production registration readiness (no persist)', () => {
  test('AR online course: modal, payload to production API (aborted), LATINO5VIP', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    const consoleErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })

    let capturedBody: Record<string, unknown> | null = null
    await page.route(POST_RE, async (route) => {
      const request = route.request()
      if (request.method() !== 'POST') {
        await route.continue()
        return
      }
      try {
        capturedBody = JSON.parse(request.postData() || '{}') as Record<string, unknown>
      } catch {
        capturedBody = {}
      }
      await route.abort('failed')
    })

    await page.route('**/api/academy/v1/registration-eligibility**', async (route) => {
      await route.continue()
    })

    const dialog = await openLadyStyleModal(page)
    await fillRegistrationForm(page)

    await expect(page.locator('[data-srm-promo-code]')).toHaveValue(/LATINO5VIP/i)

    await dialog.locator('#srm-submit-btn').click()

    await expect.poll(() => capturedBody, { timeout: 20_000 }).not.toBeNull()

    expect(capturedBody!.serviceKind).toBe('online_course')
    expect(capturedBody!.serviceKind).toBe('private_lesson_offering')
    expect(capturedBody!.fullName).toBe('فحص إنتاج')
    expect(capturedBody!.email).toBe('production-readiness@example.invalid')
    expect(capturedBody!.whatsappCountryCode).toMatch(/\+972/)
    expect(capturedBody!.whatsappNationalNumber).toBeTruthy()
    expect(capturedBody!.location).toBe('تل أبيب')
    expect(capturedBody!.gender).toBe('female')
    expect(capturedBody!.customerNotes).toContain('فحص')
    expect(String(capturedBody!.promoCode).toUpperCase()).toBe('LATINO5VIP')

    const blocking = [...pageErrors, ...consoleErrors].filter(
      (m) => !/failed|aborted|net::ERR_FAILED/i.test(m),
    )
    expect(blocking).toEqual([])

    await dialog.locator('[data-srm-close]').click()
    await expect
      .poll(async () => dialog.evaluate((el) => !(el as HTMLDialogElement).open))
      .toBe(true)
  })

  test('EN coaching: LTR modal opens and closes', async ({ page }) => {
    await page.goto('/en/coaching.html')
    await waitForRegistrationBundle(page)
    await page.locator('button.registration-modal-cta').first().click()
    const dialog = page.locator('#seham-registration-modal')
    await expect(dialog).toBeVisible()
    const dir = await dialog.evaluate((el) => getComputedStyle(el).direction)
    expect(dir).toBe('ltr')
    await dialog.locator('[data-srm-close]').click()
  })

  for (const width of MOBILE_WIDTHS) {
    test(`mobile ${width}px: modal layout, scroll, 16px inputs`, async ({ page }) => {
      await page.setViewportSize({ width, height: 640 })
      const dialog = await openLadyStyleModal(page)

      await assertModalFitsViewport(dialog)
      await assertScrollRegion(dialog)
      await assertSubmitReachable(dialog)
      await assertInputFont16(dialog)

      await fillRegistrationForm(page)
      await dialog.locator('select[name="gender"]').selectOption('female')
      await expect(dialog.locator('input[name="cc"]')).toBeVisible()
      await expect(dialog.locator('input[name="phone"]')).toBeVisible()

      await page.screenshot({
        path: `test-results/mobile-reg-modal-${width}.png`,
        fullPage: false,
      })

      await dialog.locator('[data-srm-close]').click()
    })
  }
})