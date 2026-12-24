import { expect, test, type Page } from '@playwright/test'

/** Mirrors backend/src/studio/studio-paths.ts STUDIO_HTML_PATHS (published marketing). */
const MARKETING_PAGES = [
  '/index.html',
  '/about.html',
  '/online-course.html',
  '/courses.html',
  '/classes.html',
  '/classes-individual.html',
  '/classes-groups.html',
  '/classes-couples.html',
  '/coaching.html',
  '/self-training.html',
  '/faq.html',
  '/contact.html',
  '/videos.html',
  '/privacy.html',
  '/accessibility.html',
  '/account.html',
  '/library.html',
  '/lesson.html',
  '/register.html',
  '/checkout.html',
  '/gift.html',
  '/redeem-gift.html',
  '/membership.html',
  '/en/index.html',
  '/en/about.html',
  '/en/online-course.html',
  '/en/courses.html',
  '/en/classes.html',
  '/en/classes-individual.html',
  '/en/classes-groups.html',
  '/en/classes-couples.html',
  '/en/coaching.html',
  '/en/self-training.html',
  '/en/faq.html',
  '/en/contact.html',
  '/en/videos.html',
  '/en/privacy.html',
  '/en/accessibility.html',
  '/en/account.html',
  '/en/library.html',
  '/en/lesson.html',
  '/en/register.html',
  '/en/checkout.html',
  '/en/gift.html',
  '/en/redeem-gift.html',
  '/en/membership.html',
] as const

const POST_RE =
  /\/api\/academy\/v1\/registration-requests(?:\?.*)?$/

async function waitForRegistration(page: Page) {
  await page.waitForFunction(() => Boolean(document.getElementById('seham-registration-modal')))
  await page.waitForFunction(() => Boolean((window as unknown as { SehamAcademyApi?: unknown }).SehamAcademyApi))
}

test.describe('Prelaunch site audit (Production)', () => {
  test('inventory: all marketing pages load', async ({ request }) => {
    const bad: string[] = []
    for (const path of MARKETING_PAGES) {
      const res = await request.get(path, { maxRedirects: 5 })
      if (res.status() !== 200) bad.push(`${path} -> ${res.status()}`)
    }
    expect(bad, bad.join('\n')).toEqual([])
  })

  test('no localhost / stray .com links on key pages', async ({ page }) => {
    const samples = ['/index.html', '/classes-individual.html', '/en/coaching.html', '/gift.html']
    const offenders: string[] = []
    for (const path of samples) {
      await page.goto(path)
      const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href') || ''))
      hrefs.forEach((h) => {
        if (/localhost|127\.0\.0\.1|:5500|:3000/i.test(h)) offenders.push(`${path}: ${h}`)
        if (/sehamlatino\.com/i.test(h) && !/sehamlatino\.co/i.test(h)) offenders.push(`${path}: ${h}`)
      })
    }
    expect(offenders).toEqual([])
  })

  test('API: service-offerings + private-lesson-offerings + resolveApiRoot relative', async ({ page }) => {
    const failures: string[] = []
    page.on('requestfailed', (r) => {
      if (r.url().includes('/api/academy/v1')) failures.push(`${r.failure()?.errorText} ${r.url()}`)
    })
    await page.goto('/register.html')
    await waitForRegistration(page)
    const probe = await page.evaluate(async () => {
      const api = (window as unknown as {
        SehamAcademyApi: {
          resolveApiRoot: () => string
          getServiceOfferings: (l: string) => Promise<unknown>
          getPrivateLessonOfferings: (l: string) => Promise<unknown>
        }
      }).SehamAcademyApi
      const root = api.resolveApiRoot()
      let ar = 'ok'
      let en = 'ok'
      try {
        await api.getServiceOfferings('ar')
      } catch (e) {
        ar = e instanceof Error ? e.message : String(e)
      }
      try {
        await api.getPrivateLessonOfferings('en')
      } catch (e) {
        en = e instanceof Error ? e.message : String(e)
      }
      return { root, ar, en }
    })
    expect(failures).toEqual([])
    expect(probe.root).toBe('/api/academy/v1')
    expect(probe.ar).toBe('ok')
    expect(probe.en).toBe('ok')
  })

  test('in-person individual AR: package picker shows 3 priced options', async ({ page }) => {
    await page.goto('/classes-individual.html')
    await waitForRegistration(page)
    await page.locator('.lsp-packages-register[data-package-scope="#lady-private"]').click()
    const dialog = page.locator('#seham-registration-modal')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('#srm-packages-list .srm-package')).toHaveCount(3)
    await expect(dialog.locator('.srm-package__price').first()).toContainText('₪')
    await dialog.locator('#srm-packages-list .srm-package').first().click()
    await expect(dialog.locator('.srm-package.is-selected')).toHaveCount(1)
  })

  test('in-person individual EN: friends workshop single package', async ({ page }) => {
    await page.goto('/en/classes-individual.html')
    await waitForRegistration(page)
    await page.locator('.lsp-packages-register[data-package-scope="#friends"]').click()
    await expect(page.locator('#srm-packages-list .srm-package')).toHaveCount(1)
  })

  test('registration POST payload: in-person package + LATINO5VIP (aborted)', async ({ page }) => {
    let body: Record<string, unknown> | null = null
    await page.route(POST_RE, async (route) => {
      if (route.request().method() === 'POST') {
        body = JSON.parse(route.request().postData() || '{}')
        await route.abort('failed')
      } else await route.continue()
    })
    await page.goto('/classes-individual.html')
    await waitForRegistration(page)
    await page.locator('.lsp-packages-register').first().click()
    await page.locator('#srm-packages-list .srm-package[data-slug="in-person-private-pack-5"]').click()
    const form = page.locator('#seham-registration-modal form.srm-inner')
    await form.locator('input[name="fullName"]').fill('Prelaunch')
    await form.locator('input[name="email"]').fill('prelaunch@example.invalid')
    await form.locator('input[name="cc"]').fill('+972')
    await form.locator('input[name="phone"]').fill('501234567')
    await form.locator('input[name="location"]').fill('Nazareth')
    await form.locator('select[name="gender"]').selectOption('female')
    await form.locator('[data-srm-promo-code]').fill('LATINO5VIP')
    await page.locator('#srm-submit-btn').click()
    await expect.poll(() => body).not.toBeNull()
    expect(body!.serviceKind).toBe('studio_offering')
    expect(body!.serviceSlug).toBe('bachata-lady-style-in-person')
    expect(String(body!.customerNotes)).toContain('5')
    expect(String(body!.promoCode).toUpperCase()).toBe('LATINO5VIP')
  })

  test('classes-groups AR: beginners course shows 2 packages', async ({ page }) => {
    await page.goto('/classes-groups.html')
    await waitForRegistration(page)
    await page.locator('.lsp-packages-register[data-package-scope="#beginners"]').click()
    await expect(page.locator('#srm-packages-list .srm-package')).toHaveCount(2)
  })

  test('classes-couples AR: private packs show 3 options', async ({ page }) => {
    await page.goto('/classes-couples.html')
    await waitForRegistration(page)
    await page.locator('.lsp-packages-register[data-package-scope=".couples-packs"]').first().click()
    await expect(page.locator('#srm-packages-list .srm-package')).toHaveCount(3)
  })

  test('mobile 375: in-person package modal scroll + submit btn', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await page.goto('/classes-individual.html')
    await waitForRegistration(page)
    await page.locator('.lsp-packages-register').first().click()
    await expect(page.locator('#srm-scroll')).toBeVisible()
    await expect(page.locator('#srm-submit-btn')).toBeVisible()
  })
})