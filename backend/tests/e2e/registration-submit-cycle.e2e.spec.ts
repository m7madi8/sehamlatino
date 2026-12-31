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

async function openServiceRegistrationModal(page: Page) {
  await page.goto('/register.html')
  await waitForModalReady(page)
  await page.locator('button.registration-modal-cta').click()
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
    await openServiceRegistrationModal(page)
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

    await openServiceRegistrationModal(page)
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

    await openServiceRegistrationModal(page)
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

    await openServiceRegistrationModal(page)
    await fillValid(page)
    const submit = page.locator('#srm-submit-btn')
    await submit.click({ clickCount: 2, delay: 40 })
    await expect(page.locator('#srm-thanks')).toBeVisible()
    expect(posts).toBe(1)
  })

  test('contact page remains visible on mobile cold reloads', async ({ page }) => {
    await page.setViewportSize({ width: 440, height: 870 })
    for (let i = 0; i < 3; i++) {
      await page.goto('/contact.html', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.contact-title')).toBeVisible({ timeout: 8000 })
      await expect(page.locator('#contactFormOpen')).toBeVisible()
      const opacity = await page.evaluate(() => getComputedStyle(document.body).opacity)
      expect(parseFloat(opacity)).toBeGreaterThan(0.9)
      await page.evaluate(() => {
        document.documentElement.classList.add('js-seham-reveal-pending', 'sl-leaving')
        document.body.style.opacity = '0'
      })
      await page.reload({ waitUntil: 'domcontentloaded' })
    }
    await expect(page.locator('.contact-title')).toBeVisible({ timeout: 8000 })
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

  test('contact program topic opens in-site registration form', async ({ page }) => {
    await page.goto('/contact.html')
    await waitForModalReady(page)
    await page.locator('#contactTopic').selectOption('online')
    await expect(page.locator('#contactServicePanel')).toBeVisible()
    await expect(page.locator('#supportRequestForm')).toBeHidden()
    await page.locator('#contactFormOpen').click()
    await expect(page.locator('#seham-registration-modal')).toBeVisible()
    await expect(page.locator('#srm-service')).toContainText('كورس ليدي ستايل أونلاين')
  })

  test('contact registration modal close restores page scroll', async ({ page }) => {
    await page.setViewportSize({ width: 440, height: 870 })
    await page.goto('/contact.html')
    await waitForModalReady(page)
    await page.locator('#contactTopic').selectOption('online')
    await page.locator('#contactFormOpen').click()
    await expect(page.locator('#seham-registration-modal')).toBeVisible()
    await page.locator('[data-srm-close]').click()
    await expect(page.locator('#seham-registration-modal')).toBeHidden()
    await page.waitForFunction(
      () =>
        !document.documentElement.classList.contains('is-scroll-locked') &&
        document.body.style.position !== 'fixed',
    )
    await page.locator('#contactTopic').selectOption('support')
    await expect(page.locator('#supportRequestForm')).toBeVisible()
    await expect(page.locator('.contact-title')).toBeVisible()
  })

  test('contact support topic does not expand horizontal scroll width', async ({ page }) => {
    const widths = [320, 360, 390, 414, 440]
    for (const width of widths) {
      await page.setViewportSize({ width, height: 870 })
      await page.goto('/contact.html', { waitUntil: 'domcontentloaded' })
      const before = await page.evaluate(() => document.documentElement.scrollWidth)
      await page.locator('#contactTopic').selectOption('support')
      const after = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        scrollX: window.scrollX,
        hpLeft: document.getElementById('supportWebsite')?.getBoundingClientRect().left ?? null,
      }))
      expect(after.scrollWidth).toBeLessThanOrEqual(after.clientWidth + 2)
      expect(after.scrollX).toBe(0)
      expect(after.hpLeft).not.toBeLessThan(-4)
      expect(before).toBeLessThanOrEqual(width + 2)
    }
  })

  test('EN contact support topic does not expand horizontal scroll width', async ({ page }) => {
    for (const width of [320, 440]) {
      await page.setViewportSize({ width, height: 870 })
      await page.goto('/en/contact.html', { waitUntil: 'domcontentloaded' })
      await page.locator('#contactTopic').selectOption('support')
      await page.locator('#contactTopic').selectOption('online')
      await page.locator('#contactTopic').selectOption('support')
      const after = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      expect(after.scrollWidth).toBeLessThanOrEqual(after.clientWidth + 2)
    }
  })

  test('selecting Technical Support does not submit or open registration modal', async ({ page }) => {
    const supportPost =
      /\/api\/academy\/v1\/support-requests(?:\?.*)?$/
    let posts = 0
    await page.route(supportPost, async (route) => {
      if (route.request().method() === 'POST') posts += 1
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ accepted: true, message: 'ok' }),
      })
    })
    await page.setViewportSize({ width: 440, height: 870 })
    await page.goto('/contact.html')
    await waitForModalReady(page)
    await page.locator('#contactTopic').selectOption('online')
    await page.locator('#contactTopic').selectOption('support')
    await expect(page.locator('#supportRequestForm')).toBeVisible()
    await expect(page.locator('#seham-registration-modal')).toBeHidden()
    await expect(page.locator('#contactFormStatus')).toBeHidden()
    expect(posts).toBe(0)
    const scrollOk = await page.evaluate(
      () =>
        !document.documentElement.classList.contains('is-scroll-locked') &&
        document.body.style.position !== 'fixed',
    )
    expect(scrollOk).toBe(true)
  })

  test('contact mobile support topic keeps page chrome visible', async ({ page }) => {
    await page.setViewportSize({ width: 440, height: 870 })
    await page.goto('/contact.html', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.contact-title')).toBeVisible({ timeout: 8000 })

    const before = await page.evaluate(() => ({
      bodyOpacity: getComputedStyle(document.body).opacity,
      mainVisible: !!document.querySelector('main.contact-salon'),
      headerDisplay: getComputedStyle(document.querySelector('.site-header')!).display,
      supportHidden: document.getElementById('supportRequestForm')?.hasAttribute('hidden'),
      modalOpen: document.getElementById('seham-registration-modal')?.open === true,
    }))
    expect(parseFloat(before.bodyOpacity)).toBeGreaterThan(0.9)
    expect(before.supportHidden).toBe(true)

    await page.locator('#contactTopic').selectOption('support')

    const afterSupport = await page.evaluate(() => {
      const body = document.body
      const main = document.querySelector('main.contact-salon')
      const header = document.querySelector('.site-header')
      const support = document.getElementById('supportRequestForm')
      const dialog = document.getElementById('seham-registration-modal')
      return {
        bodyOpacity: getComputedStyle(body).opacity,
        bodyPosition: body.style.position,
        mainOpacity: main ? getComputedStyle(main).opacity : '',
        headerOpacity: header ? getComputedStyle(header).opacity : '',
        supportDisplay: support ? getComputedStyle(support).display : '',
        supportHidden: support?.hasAttribute('hidden'),
        modalOpen: dialog?.open === true,
        scrollLocked: document.documentElement.classList.contains('is-scroll-locked'),
      }
    })
    expect(parseFloat(afterSupport.bodyOpacity)).toBeGreaterThan(0.9)
    expect(afterSupport.modalOpen).toBe(false)
    expect(afterSupport.scrollLocked).toBe(false)
    expect(afterSupport.supportHidden).toBe(false)
    expect(afterSupport.supportDisplay).not.toBe('none')
    expect(parseFloat(afterSupport.mainOpacity)).toBeGreaterThan(0.9)
    expect(parseFloat(afterSupport.headerOpacity)).toBeGreaterThan(0.9)

    await page.locator('#contactTopic').selectOption('online')
    await expect(page.locator('#contactServicePanel')).toBeVisible()
    await expect(page.locator('#supportRequestForm')).toBeHidden()

    await page.locator('#contactTopic').selectOption('support')
    await expect(page.locator('#supportRequestForm')).toBeVisible()
    await expect(page.locator('.contact-title')).toBeVisible()
    await expect(page.locator('#seham-registration-modal')).toBeHidden()
  })

  test('EN contact mobile support topic keeps page chrome visible', async ({ page }) => {
    await page.setViewportSize({ width: 440, height: 870 })
    await page.goto('/en/contact.html', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.contact-title')).toBeVisible({ timeout: 8000 })

    await page.locator('#contactTopic').selectOption('support')

    const afterSupport = await page.evaluate(() => {
      const body = document.body
      const main = document.querySelector('main.contact-salon')
      const header = document.querySelector('.site-header')
      const support = document.getElementById('supportRequestForm')
      const dialog = document.getElementById('seham-registration-modal')
      return {
        bodyOpacity: getComputedStyle(body).opacity,
        supportHidden: support?.hasAttribute('hidden'),
        supportDisplay: support ? getComputedStyle(support).display : '',
        modalOpen: dialog?.open === true,
        scrollLocked: document.documentElement.classList.contains('is-scroll-locked'),
        mainOpacity: main ? getComputedStyle(main).opacity : '',
        headerOpacity: header ? getComputedStyle(header).opacity : '',
      }
    })
    expect(parseFloat(afterSupport.bodyOpacity)).toBeGreaterThan(0.9)
    expect(afterSupport.modalOpen).toBe(false)
    expect(afterSupport.scrollLocked).toBe(false)
    expect(afterSupport.supportHidden).toBe(false)
    expect(parseFloat(afterSupport.mainOpacity)).toBeGreaterThan(0.9)
    expect(parseFloat(afterSupport.headerOpacity)).toBeGreaterThan(0.9)

    await page.locator('#contactTopic').selectOption('coaching')
    await expect(page.locator('#contactServicePanel')).toBeVisible()
    await expect(page.locator('#supportRequestForm')).toBeHidden()
    await page.locator('#contactTopic').selectOption('support')
    await expect(page.locator('#supportRequestForm')).toBeVisible()
    await expect(page.locator('.contact-title')).toBeVisible()
  })

  test('contact technical support stays on site (no mailto)', async ({ page }) => {
    const supportPost =
      /\/api\/academy\/v1\/support-requests(?:\?.*)?$/
    await page.route(supportPost, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'شكرًا لك. استلمنا طلب الدعم.',
          accepted: true,
          requestReference: 'SUP-MOCK-E2E',
        }),
      })
    })
    await page.setViewportSize({ width: 440, height: 870 })
    await page.goto('/contact.html')
    await waitForModalReady(page)
    await page.locator('#contactTopic').selectOption('support')
    await expect(page.locator('#supportRequestForm')).toBeVisible()
    await expect(page.locator('.contact-title')).toBeVisible()
    await page.locator('#supportCategory').selectOption('library')
    await page.locator('#supportFullName').fill('اختبار دعم')
    await page.locator('#supportEmail').fill('support-e2e@example.invalid')
    await page.locator('#supportWhatsappNationalNumber').fill('501234567')
    await page.locator('#supportMessage').fill('لا أستطيع الوصول إلى دروسي في المكتبة.')
    await page.locator('#contactFormOpen').click()
    await expect(page.locator('#contactFormStatus')).toHaveClass(/is-success/)
    expect(page.url()).toMatch(/contact\.html/)
  })

  test('EN contact technical support submits successfully', async ({ page }) => {
    const supportPost =
      /\/api\/academy\/v1\/support-requests(?:\?.*)?$/
    await page.route(supportPost, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Thank you. We received your support request.',
          accepted: true,
          requestReference: 'SUP-MOCK-E2E-EN',
        }),
      })
    })
    await page.setViewportSize({ width: 440, height: 870 })
    await page.goto('/en/contact.html')
    await waitForModalReady(page)
    await page.locator('#contactTopic').selectOption('support')
    await expect(page.locator('#supportRequestForm')).toBeVisible()
    await page.locator('#supportCategory').selectOption('library')
    await page.locator('#supportFullName').fill('Support E2E')
    await page.locator('#supportEmail').fill('support-e2e-en@example.invalid')
    await page.locator('#supportWhatsappNationalNumber').fill('501234567')
    await page.locator('#supportMessage').fill('I cannot access my lessons in the library.')
    await page.locator('#contactFormOpen').click()
    await expect(page.locator('#contactFormStatus')).toHaveClass(/is-success/)
    expect(page.url()).toMatch(/\/en\/contact\.html/)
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
    await openServiceRegistrationModal(page)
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
    await openServiceRegistrationModal(page)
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
      await page.waitForSelector(svc.open)
      await page.locator(svc.open).first().click()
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
