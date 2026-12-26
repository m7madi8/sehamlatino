import { expect, test, type Page } from '@playwright/test'

const POST_RE = /\/api\/academy\/v1\/registration-requests(?:\?.*)?$/

async function waitForModalReady(page: Page) {
  await page.waitForFunction(() => Boolean(document.getElementById('seham-registration-modal')))
  await page.waitForFunction(() =>
    Boolean(
      (window as unknown as { SehamAcademyApi?: { submitRegistrationRequest?: unknown } })
        .SehamAcademyApi?.submitRegistrationRequest,
    ),
  )
}

async function openOnlineModal(page: Page) {
  await page.goto('/online-course.html')
  await waitForModalReady(page)
  await page.locator('a.course-cta[data-seham-registration-open]').first().click()
  await expect(page.locator('#seham-registration-modal')).toBeVisible()
}

async function fillValid(page: Page) {
  const form = page.locator('#seham-registration-modal form.srm-inner')
  await form.locator('input[name="fullName"]').fill('اختبار إرسال')
  await form.locator('input[name="email"]').fill('submit-cycle@example.invalid')
  await form.locator('input[name="cc"]').fill('+972')
  await form.locator('input[name="phone"]').fill('501234567')
  const loc = form.locator('input[name="location"]')
  if (await loc.isVisible()) await loc.fill('حيفا')
  const gender = form.locator('select[name="gender"]')
  if (await gender.isVisible()) await gender.selectOption('female')
}

test.describe('Registration submit cycle', () => {
  test('empty submit shows validation and keeps the modal open', async ({ page }) => {
    await openOnlineModal(page)
    await page.locator('#srm-submit-btn').click()
    await expect(page.locator('#srm-status')).toBeVisible()
    await expect(page.locator('#srm-status')).toHaveText(
      'يرجى التأكد من إدخال جميع البيانات المطلوبة بشكل صحيح.',
    )
    await expect(page.locator('#srm-thanks')).toBeHidden()
    await expect(page.locator('#seham-registration-modal')).toBeVisible()
  })

  test('mocked success shows thank-you only after confirmed create', async ({ page }) => {
    let posts = 0
    await page.route(POST_RE, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      posts += 1
      await new Promise((r) => setTimeout(r, 250))
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'شكرًا لك. استلمنا طلب التسجيل وسنراجعه قريبًا.',
          requestReference: 'REG-MOCK-SUCCESS',
          status: 'new',
        }),
      })
    })

    await openOnlineModal(page)
    await fillValid(page)
    const submit = page.locator('#srm-submit-btn')
    await submit.click()
    await expect(submit).toHaveText('جارٍ إرسال الطلب...')
    await expect(page.locator('#srm-thanks')).toBeVisible()
    await expect(page.locator('#srm-thanks-body')).toHaveText(
      'شكراً لك! تم استلام طلبك بنجاح. ستتم مراجعة التفاصيل والتواصل معك قريباً.',
    )
    expect(posts).toBe(1)
  })

  test('mocked failure keeps form data and shows a clear error', async ({ page }) => {
    await page.route(POST_RE, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Invalid phone number.', code: 'spam_rejected' }),
      })
    })

    await openOnlineModal(page)
    await fillValid(page)
    await page.locator('#srm-submit-btn').click()
    await expect(page.locator('#srm-status')).toBeVisible()
    await expect(page.locator('#srm-status')).toContainText(
      'لم نتمكن من إرسال طلبك حالياً. يرجى المحاولة مرة أخرى.',
    )
    await expect(page.locator('#srm-thanks')).toBeHidden()
    await expect(page.locator('#seham-registration-modal input[name="fullName"]')).toHaveValue(
      'اختبار إرسال',
    )
    await expect(page.locator('#seham-registration-modal input[name="email"]')).toHaveValue(
      'submit-cycle@example.invalid',
    )
  })

  test('double click sends one POST', async ({ page }) => {
    let posts = 0
    await page.route(POST_RE, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      posts += 1
      await new Promise((r) => setTimeout(r, 400))
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ requestReference: 'REG-MOCK-ONCE', status: 'new' }),
      })
    })

    await openOnlineModal(page)
    await fillValid(page)
    const submit = page.locator('#srm-submit-btn')
    await submit.click({ clickCount: 2, delay: 40 })
    await expect(page.locator('#srm-thanks')).toBeVisible()
    expect(posts).toBe(1)
  })

  test('contact send button is clickable and asks for a topic', async ({ page }) => {
    await page.goto('/contact.html')
    const btn = page.locator('#contactFormOpen')
    await expect(btn).toBeEnabled()
    await btn.click()
    await expect(page.locator('#contactFormStatus')).toBeVisible()
    await expect(page.locator('#contactFormStatus')).toHaveText('اختاري موضوع الطلب أولاً.')
    await expect(page.locator('#seham-registration-modal')).toBeHidden()
  })

  test('mobile success thank-you is visible', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.route(POST_RE, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ requestReference: 'REG-MOCK-MOBILE', status: 'new' }),
      })
    })
    await openOnlineModal(page)
    await fillValid(page)
    await page.locator('#srm-submit-btn').click()
    await expect(page.locator('#srm-thanks')).toBeVisible()
    await expect(page.locator('#srm-thanks-body')).toContainText('شكراً لك!')
  })

  test('honeypot fill never looks like a silent no-op', async ({ page }) => {
    let posts = 0
    await page.route(POST_RE, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      posts += 1
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ requestReference: 'REG-SHOULD-NOT', status: 'new' }),
      })
    })
    await openOnlineModal(page)
    await fillValid(page)
    await page.locator('#srm-hp').fill('bot-company', { force: true })
    await page.locator('#srm-submit-btn').click()
    await expect(page.locator('#srm-status')).toBeVisible()
    await expect(page.locator('#srm-status')).toContainText(
      'لم نتمكن من إرسال طلبك حالياً. يرجى المحاولة مرة أخرى.',
    )
    await expect(page.locator('#srm-thanks')).toBeHidden()
    expect(posts).toBe(0)
  })

  const SERVICE_PAGES = [
    { name: 'register', path: '/register.html', open: 'button.registration-modal-cta' },
    { name: 'self-training', path: '/self-training.html', open: 'button.registration-modal-cta' },
    { name: 'classes', path: '/classes.html', open: 'a.sl-menu__cta[data-seham-registration-open]' },
    { name: 'coaching', path: '/coaching.html', open: '.coach-packages-register' },
  ]

  for (const svc of SERVICE_PAGES) {
    test(`mocked success on ${svc.name}`, async ({ page }) => {
      await page.route(POST_RE, async (route) => {
        if (route.request().method() !== 'POST') {
          await route.continue()
          return
        }
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ requestReference: 'REG-MOCK-' + svc.name, status: 'new' }),
        })
      })
      await page.goto(svc.path)
      await waitForModalReady(page)
      if (svc.name === 'classes') {
        const menuBtn = page.locator('button.sl-menu__open, .sl-menu-toggle, [aria-controls*="menu"]').first()
        if ((await menuBtn.count()) > 0) await menuBtn.click()
      }
      await page.waitForSelector(svc.open)
      await page.locator(svc.open).first().click({ force: svc.name === 'classes' })
      await expect(page.locator('#seham-registration-modal')).toBeVisible()
      if (svc.name === 'coaching') {
        await page.locator('#srm-packages-list .srm-package').first().click()
      }
      await fillValid(page)
      await page.locator('#srm-submit-btn').click()
      await expect(page.locator('#srm-thanks')).toBeVisible()
    })
  }
})
