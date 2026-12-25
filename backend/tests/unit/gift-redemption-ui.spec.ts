// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

describe('gift redemption success UI', () => {
  it('shows a direct course link after a digital gift is redeemed', async () => {
    document.documentElement.lang = 'en'
    document.body.innerHTML = `
      <form data-gift-redeem-form><label><input name="code"></label><button type="submit">Redeem</button></form>
      <p data-gift-redeem-status hidden></p>
      <section data-gift-redeem-summary hidden>
        <h2 data-gift-redeem-title></h2><p data-gift-redeem-price></p><p data-gift-redeem-people></p>
        <p data-gift-redeem-badge></p><p data-gift-redeem-lead></p>
      </section>
      <section data-gift-redeem-next hidden>
        <h2 data-gift-redeem-next-title></h2><p data-gift-redeem-next-body></p>
        <a data-gift-redeem-next-link hidden></a>
      </section>`

    window.SehamAcademyMessages = { t: (key: string) => key }
    window.SehamAcademyApi = {
      locale: () => 'en',
      getGiftRedeemSession: vi.fn().mockResolvedValue({ session: true, gift: { title: 'Bachata', fulfillmentMode: 'digital_course' } }),
      getMe: vi.fn().mockResolvedValue({}),
      redeemGiftSession: vi.fn().mockResolvedValue({ redemption: { fulfillmentMode: 'digital_course', courseSlug: 'bachata-lady-style' } }),
    } as never

    const source = readFileSync('../seham-studio/js/academy-gift-redeem.js', 'utf8')
    window.eval(source)
    await Promise.resolve()
    await Promise.resolve()

    const form = document.querySelector<HTMLFormElement>('[data-gift-redeem-form]')!
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))

    const next = document.querySelector<HTMLElement>('[data-gift-redeem-next]')!
    const link = document.querySelector<HTMLAnchorElement>('[data-gift-redeem-next-link]')!
    expect(next.hidden).toBe(false)
    expect(document.querySelector('[data-gift-redeem-next-title]')?.textContent).toBe('Your gift is active')
    expect(link.hidden).toBe(false)
    expect(link.getAttribute('href')).toBe('lesson.html?course=bachata-lady-style')
    expect(link.textContent).toBe('Open the course')
  })
})
