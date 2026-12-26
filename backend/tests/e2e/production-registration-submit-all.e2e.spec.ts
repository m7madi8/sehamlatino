import { expect, test, type Locator, type Page } from '@playwright/test'

const POST_RE =
  /\/api\/academy\/v1\/registration-requests(?:\?.*)?$/

type ServiceCase = {
  name: string
  path: string
  open: (page: Page) => Promise<void>
  expectKind: string
  expectSlug?: string
  pickPackage?: string
}

const FILL = {
  fullName: 'اختبار إرسال',
  email: 'submit-probe@example.invalid',
  phone: '501234567',
  location: 'حيفا',
  promo: 'LATINO5VIP',
}

async function waitForRegistrationBundle(page: Page) {
  await page.waitForFunction(() => Boolean(document.getElementById('seham-registration-modal')))
  await page.waitForFunction(() =>
    Boolean(
      (window as unknown as { SehamAcademyApi?: { submitRegistrationRequest?: unknown } })
        .SehamAcademyApi?.submitRegistrationRequest,
    ),
  )
}

async function modal(page: Page) {
  return page.locator('#seham-registration-modal')
}

async function modalForm(page: Page) {
  const d = await modal(page)
  return d.locator('form.srm-inner')
}

async function fillValidModal(page: Page, withPromo = true) {
  const form = await modalForm(page)
  await form.locator('input[name="fullName"]').fill(FILL.fullName)
  await form.locator('input[name="email"]').fill(FILL.email)
  await form.locator('input[name="cc"]').fill('+972')
  await form.locator('input[name="phone"]').fill(FILL.phone)
  const loc = form.locator('input[name="location"]')
  if (await loc.isVisible()) await loc.fill(FILL.location)
  const gender = form.locator('select[name="gender"]')
  if (await gender.isVisible()) await gender.selectOption('female')
  if (withPromo) await form.locator('[data-srm-promo-code]').fill(FILL.promo)
}

async function hookPostAbort(page: Page) {
  let captured: Record<string, unknown> | null = null
  let postCount = 0
  await page.route(POST_RE, async (route) => {
    const req = route.request()
    if (req.method() !== 'POST') {
      await route.continue()
      return
    }
    postCount += 1
    try {
      captured = JSON.parse(req.postData() || '{}') as Record<string, unknown>
    } catch {
      captured = {}
    }
    await route.abort('failed')
  })
  return {
    get captured() {
      return captured
    },
    get postCount() {
      return postCount
    },
  }
}

const SERVICE_CASES: ServiceCase[] = [
  {
    name: 'AR online course',
    path: '/online-course.html',
    open: async (page) => {
      await page.locator('a.course-cta[data-seham-registration-open]').first().click()
    },
    expectKind: 'online_course',
    expectSlug: 'bachata-lady-style',
  },
  {
    name: 'AR in-person register',
    path: '/register.html',
    open: async (page) => {
      await page.locator('button.registration-modal-cta').first().click()
    },
    expectKind: 'studio_offering',
    expectSlug: 'bachata-lady-style-in-person',
  },
  {
    name: 'AR self-training',
    path: '/self-training.html',
    open: async (page) => {
      await page.locator('button.registration-modal-cta').first().click()
    },
    expectKind: 'studio_offering',
    expectSlug: 'self-development',
  },
  {
    name: 'AR classes (menu)',
    path: '/classes.html',
    open: async (page) => {
      const menuBtn = page.locator('button.sl-menu__open, .sl-menu-toggle, [aria-controls*="menu"]').first()
      if ((await menuBtn.count()) > 0) await menuBtn.click()
      await page.locator('a.sl-menu__cta[data-seham-registration-open]').first().click({ force: true })
    },
    expectKind: 'online_course',
    expectSlug: 'bachata-lady-style',
  },
  {
    name: 'AR coaching packages',
    path: '/coaching.html',
    open: async (page) => {
      await page.locator('.coach-packages-register').first().click()
    },
    expectKind: 'private_lesson_offering',
    pickPackage: 'lady-style-pack-5',
  },
  {
    name: 'EN online course',
    path: '/en/online-course.html',
    open: async (page) => {
      await page.locator('a.course-cta[data-seham-registration-open]').first().click()
    },
    expectKind: 'online_course',
    expectSlug: 'bachata-lady-style',
  },
  {
    name: 'EN coaching modal CTA',
    path: '/en/coaching.html',
    open: async (page) => {
      await page.locator('button.registration-modal-cta').first().click()
    },
    expectKind: 'private_lesson_offering',
    pickPackage: 'lady-style-single',
  },
]

for (const svc of SERVICE_CASES) {
  test(`Production submit: ${svc.name} (desktop)`, async ({ page }) => {
    const hook = await hookPostAbort(page)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.goto(svc.path)
    await waitForRegistrationBundle(page)
    await svc.open(page)
    await expect(await modal(page)).toBeVisible()

    if (svc.pickPackage) {
      await page.locator(`#srm-packages-list .srm-package[data-slug="${svc.pickPackage}"]`).click()
    }

    await fillValidModal(page)
    const submit = page.locator('#srm-submit-btn')
    await expect(submit).toBeEnabled()
    await submit.click()

    await expect.poll(() => hook.postCount, { timeout: 20_000 }).toBe(1)
    await expect(submit).toBeEnabled()

    expect(hook.captured!.serviceKind).toBe(svc.expectKind)
    if (svc.expectSlug) expect(hook.captured!.serviceSlug).toBe(svc.expectSlug)
    if (svc.pickPackage) expect(hook.captured!.serviceSlug).toBe(svc.pickPackage)
    expect(String(hook.captured!.promoCode).toUpperCase()).toBe('LATINO5VIP')
    await expect(await modal(page)).toBeVisible()

    const blocking = errors.filter((m) => !/failed|aborted|ERR_FAILED/i.test(m))
    expect(blocking).toEqual([])
  })
}

test('Production submit: validation message when empty (AR online)', async ({ page }) => {
  await page.goto('/online-course.html')
  await waitForRegistrationBundle(page)
  await page.locator('a.course-cta[data-seham-registration-open]').first().click()
  await page.locator('#srm-submit-btn').click()
  const status = page.locator('#srm-status')
  await expect(status).toBeVisible()
  await expect(status).toHaveClass(/srm-status--error/)
  await expect(await modal(page)).toBeVisible()
})

test('Production submit: double-click sends one POST (mobile)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const hook = await hookPostAbort(page)
  await page.goto('/online-course.html')
  await waitForRegistrationBundle(page)
  await page.locator('a.course-cta[data-seham-registration-open]').first().click()
  await fillValidModal(page)
  const submit = page.locator('#srm-submit-btn')
  await submit.click({ clickCount: 2, delay: 80 })
  await expect.poll(() => hook.postCount, { timeout: 20_000 }).toBe(1)
})