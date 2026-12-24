import { expect, test } from '@playwright/test'

const API_PATHS = [
  '/api/academy/v1/service-offerings?locale=ar',
  '/api/academy/v1/service-offerings?locale=en',
  '/api/academy/v1/private-lesson-offerings?locale=ar',
  '/api/academy/v1/courses?locale=ar',
  '/api/ready',
] as const

test.describe('Production API (browser fetch)', () => {
  for (const base of ['https://www.sehamlatino.co', 'https://sehamlatino.co'] as const) {
    test(`direct fetch from page context: ${base}`, async ({ page }) => {
      const failures: string[] = []
      page.on('requestfailed', (req) => {
        if (req.url().includes('/api/')) {
          failures.push(`${req.url()} :: ${req.failure()?.errorText ?? 'failed'}`)
        }
      })

      await page.goto(`${base}/register.html`, { waitUntil: 'domcontentloaded' })

      const results = await page.evaluate(async (paths) => {
        const out: Array<{ path: string; ok: boolean; status?: number; error?: string; url: string }> = []
        for (const path of paths) {
          const url = new URL(path, window.location.origin).href
          try {
            const res = await fetch(url, {
              credentials: 'include',
              cache: 'no-store',
              headers: { Accept: 'application/json' },
            })
            const ct = res.headers.get('content-type') || ''
            out.push({ path, ok: res.ok, status: res.status, url, error: res.ok ? undefined : ct })
          } catch (err) {
            out.push({
              path,
              ok: false,
              url,
              error: err instanceof Error ? err.message : String(err),
            })
          }
        }
        const api = (window as unknown as { SehamAcademyApi?: { getServiceOfferings?: (l?: string) => Promise<unknown> } })
          .SehamAcademyApi
        let clientOk = false
        let clientError = ''
        if (api?.getServiceOfferings) {
          try {
            await api.getServiceOfferings('ar')
            clientOk = true
          } catch (e) {
            clientError = e instanceof Error ? e.message : String(e)
          }
        } else {
          clientError = 'SehamAcademyApi missing'
        }
        const apiRoot = (
          window as unknown as { SehamAcademyApi?: { resolveApiRoot?: () => string } }
        ).SehamAcademyApi?.resolveApiRoot?.()
        return {
          origin: window.location.origin,
          apiBase:
            document.querySelector('meta[name="seham-api-base"]')?.getAttribute('content') || '(default)',
          backendMeta:
            document.querySelector('meta[name="seham-backend-origin"]')?.getAttribute('content') || '(none)',
          apiRoot,
          results: out,
          clientOk,
          clientError,
        }
      }, [...API_PATHS])

      if (base.includes('www.')) {
        expect(results.apiRoot).toBe('/api/academy/v1')
      }

      expect(failures, `requestfailed: ${failures.join('; ')}`).toEqual([])

      for (const row of results.results) {
        expect(row.ok, `${row.url} -> ${row.error}`).toBe(true)
        expect(row.status).toBe(200)
      }
      expect(results.clientOk, results.clientError).toBe(true)
    })
  }

  test('modal open triggers service-offerings without network_error', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /network_error|SSL/i.test(msg.text())) errors.push(msg.text())
    })
    page.on('requestfailed', (req) => {
      if (req.url().includes('service-offerings')) {
        errors.push(`${req.failure()?.errorText} ${req.url()}`)
      }
    })

    await page.goto('https://www.sehamlatino.co/self-training.html')
    await page.waitForFunction(() => Boolean((window as unknown as { SehamAcademyApi?: unknown }).SehamAcademyApi))
    await page.locator('button.registration-modal-cta').first().click()
    await page.waitForTimeout(1500)
    expect(errors).toEqual([])
  })
})