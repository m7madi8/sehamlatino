import { test, expect } from '@playwright/test'

const PATHS = [
  '/',
  '/about.html',
  '/classes.html',
  '/classes-individual.html',
  '/classes-groups.html',
  '/classes-couples.html',
  '/coaching.html',
  '/online-course.html',
  '/self-training.html',
  '/courses.html',
  '/contact.html',
  '/checkout.html',
  '/gift.html',
  '/en/',
  '/en/classes.html',
  '/en/coaching.html',
  '/en/online-course.html',
  '/en/self-training.html',
] as const

const WIDTHS = [360, 390, 768, 1440, 1920] as const

const DISPLAY_FONT_RE = /ruqaa|ruq'ah|aref|artistic/i

test.describe('heading clip audit', () => {
  for (const route of PATHS) {
    for (const width of WIDTHS) {
      test(`${route} @ ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: Math.min(900, width * 1.6) })
        await page.goto(route, { waitUntil: 'domcontentloaded' })
        await page.evaluate(() => document.fonts?.ready)
        await page.waitForFunction(() =>
          document.documentElement.classList.contains('js-seham-reveal-ready') ||
            document.documentElement.classList.contains('js-seham-reveal-fallback') ||
            !document.documentElement.classList.contains('js-seham-reveal-pending'),
        )
        await page.waitForTimeout(200)

        const audit = await page.evaluate((fontReSource) => {
          const fontRe = new RegExp(fontReSource, 'i')
          const clipped: { tag: string; text: string; cause: string }[] = []

          const headings = document.querySelectorAll('h1, h2, h3, h4')
          for (const el of headings) {
            const style = window.getComputedStyle(el)
            if (style.visibility === 'hidden' || style.display === 'none') continue
            const rect = el.getBoundingClientRect()
            if (rect.width < 2 || rect.height < 2) continue

            const isDisplay = fontRe.test(style.fontFamily) || el.closest('.academy, .sip, .lsp, .ho, .course-hero')
            if (!isDisplay && !fontRe.test(style.fontFamily)) continue

            const overflowY = style.overflowY
            const overflowX = style.overflowX
            const padY =
              parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
            const padX =
              parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
            /** Ruqaa optical overflow vs rounded clientHeight — ignore sub‑8px slack */
            const slack = 8
            const clipY = el.scrollHeight > el.clientHeight + padY + slack
            const clipX = el.scrollWidth > el.clientWidth + padX + slack

            if (!clipY && !clipX) continue

            let cause = 'tight box / line metrics'
            if (overflowY === 'hidden' || overflowX === 'hidden' || style.overflow === 'hidden') {
              cause = 'overflow hidden on heading or ancestor'
            } else if (parseFloat(style.lineHeight) < 1.35 && style.lineHeight !== 'normal') {
              cause = 'line-height too tight'
            } else if (style.webkitLineClamp !== 'none' && style.webkitLineClamp !== '') {
              cause = 'line-clamp'
            } else if (style.textOverflow === 'ellipsis' || style.whiteSpace === 'nowrap') {
              cause = 'truncate or nowrap'
            }

            clipped.push({
              tag: el.tagName.toLowerCase(),
              text: (el.textContent || '').trim().slice(0, 80),
              cause,
            })
          }

          const root = document.documentElement
          const hScroll = root.scrollWidth > root.clientWidth + 1

          return { clipped, hScroll }
        }, DISPLAY_FONT_RE.source)

        expect(
          audit.hScroll,
          `horizontal scroll on ${route} @ ${width}px`,
        ).toBe(false)

        expect(
          audit.clipped,
          `clipped headings on ${route} @ ${width}px: ${JSON.stringify(audit.clipped, null, 2)}`,
        ).toEqual([])
      })
    }
  }
})