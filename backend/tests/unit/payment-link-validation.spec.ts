// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { registrationPaymentRequiredTemplate } from '@/email/templates/registration-payment-required'
import { validatePaymentCheckoutUrl, safeValidatePaymentCheckoutUrl, PaymentUrlValidationError } from '@/lib/validate-payment-url'

describe('Payment URL validator', () => {
  it('accepts valid Hyp HTTPS URL', () => {
    const url = 'https://pay.hyp.co.il/p/?Order=TEST-123&Amount=100'
    expect(validatePaymentCheckoutUrl(url)).toBe(url)
  })

  it('rejects Hyp HTTP URL', () => {
    expect(() => validatePaymentCheckoutUrl('http://pay.hyp.co.il/p/?Order=TEST'))
      .toThrow(PaymentUrlValidationError)
    const err = expect(() => validatePaymentCheckoutUrl('http://pay.hyp.co.il/p/?Order=TEST'))
      .toThrowError(/must use HTTPS/)
  })

  it('rejects untrusted HTTPS domain', () => {
    expect(() => validatePaymentCheckoutUrl('https://evil.com/pay/?Order=TEST'))
      .toThrow(PaymentUrlValidationError)
  })

  it('rejects deceptive Hyp hostname', () => {
    expect(() => validatePaymentCheckoutUrl('https://hyp.evil.com/p/?Order=TEST'))
      .toThrow(PaymentUrlValidationError)
  })

  it('rejects malformed URL', () => {
    expect(() => validatePaymentCheckoutUrl('not-a-url'))
      .toThrow(PaymentUrlValidationError)
  })

  it('rejects missing URL', () => {
    expect(() => validatePaymentCheckoutUrl(null))
      .toThrow(PaymentUrlValidationError)
    expect(() => validatePaymentCheckoutUrl(undefined))
      .toThrow(PaymentUrlValidationError)
    expect(() => validatePaymentCheckoutUrl(''))
      .toThrow(PaymentUrlValidationError)
  })

  it('rejects URL with embedded credentials', () => {
    expect(() => validatePaymentCheckoutUrl('https://user:pass@pay.hyp.co.il/p/?Order=TEST'))
      .toThrow(PaymentUrlValidationError)
  })

  it('rejects URL with unexpected port', () => {
    expect(() => validatePaymentCheckoutUrl('https://pay.hyp.co.il:8080/p/?Order=TEST'))
      .toThrow(PaymentUrlValidationError)
  })

  it('preserves original checkout query parameters', () => {
    const url = 'https://pay.hyp.co.il/p/?Order=ORD-123&Amount=29000&Currency=ILS'
    expect(validatePaymentCheckoutUrl(url)).toBe(url)
  })

  it('safeValidatePaymentCheckoutUrl returns null for invalid URLs', () => {
    expect(safeValidatePaymentCheckoutUrl(null)).toBe(null)
    expect(safeValidatePaymentCheckoutUrl('http://pay.hyp.co.il/p/')).toBe(null)
    expect(safeValidatePaymentCheckoutUrl('https://evil.com/')).toBe(null)
  })

  it('safeValidatePaymentCheckoutUrl returns URL for valid URLs', () => {
    const url = 'https://pay.hyp.co.il/p/?Order=TEST'
    expect(safeValidatePaymentCheckoutUrl(url)).toBe(url)
  })
})

describe('Payment link validation in email template', () => {
  it('shows CTA button when paymentUrl is valid Hyp HTTPS URL', () => {
    const { html, subject } = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'Test User',
        serviceTitle: 'Private Lesson',
        totalMinor: 29000,
        currency: 'ILS',
        paymentUrl: 'https://pay.hyp.co.il/p/?Order=TEST-123',
        requestReference: 'REG-1',
        orderReference: 'ORD-1',
      },
      ['https://www.sehamlatino.co'],
    )
    expect(subject).toBe('Approved — complete your payment')
    expect(html).toContain('Complete payment')
    expect(html).toContain('https://pay.hyp.co.il/p/?Order=TEST-123')
    expect(html).toContain('href="https://pay.hyp.co.il/p/?Order=TEST-123"')
  })

  it('hides CTA button when paymentUrl is Hyp HTTP URL', () => {
    const { html } = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'Test User',
        serviceTitle: 'Private Lesson',
        totalMinor: 29000,
        currency: 'ILS',
        paymentUrl: 'http://pay.hyp.co.il/p/?Order=TEST',
        requestReference: 'REG-2',
        orderReference: 'ORD-2',
      },
      ['https://www.sehamlatino.co'],
    )
    expect(html).not.toContain('Complete payment')
    expect(html).not.toMatch(/<a[^>]*class="sl-cta"/)
  })

  it('hides CTA button when paymentUrl is untrusted HTTPS domain', () => {
    const { html } = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'Test User',
        serviceTitle: 'Private Lesson',
        totalMinor: 29000,
        currency: 'ILS',
        paymentUrl: 'https://evil.com/pay/?Order=TEST',
        requestReference: 'REG-3',
        orderReference: 'ORD-3',
      },
      ['https://www.sehamlatino.co'],
    )
    expect(html).not.toContain('Complete payment')
    expect(html).not.toMatch(/<a[^>]*class="sl-cta"/)
  })

  it('hides CTA button when paymentUrl is deceptive Hyp hostname', () => {
    const { html } = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'Test User',
        serviceTitle: 'Private Lesson',
        totalMinor: 29000,
        currency: 'ILS',
        paymentUrl: 'https://hyp.evil.com/p/?Order=TEST',
        requestReference: 'REG-4',
        orderReference: 'ORD-4',
      },
      ['https://www.sehamlatino.co'],
    )
    expect(html).not.toContain('Complete payment')
    expect(html).not.toMatch(/<a[^>]*class="sl-cta"/)
  })

  it('hides CTA button when paymentUrl is malformed', () => {
    const { html } = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'Test User',
        serviceTitle: 'Private Lesson',
        totalMinor: 29000,
        currency: 'ILS',
        paymentUrl: 'not-a-url',
        requestReference: 'REG-5',
        orderReference: 'ORD-5',
      },
      ['https://www.sehamlatino.co'],
    )
    expect(html).not.toContain('Complete payment')
    expect(html).not.toMatch(/<a[^>]*class="sl-cta"/)
  })

  it('hides CTA button when paymentUrl is missing', () => {
    const { html } = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'Test User',
        serviceTitle: 'Private Lesson',
        totalMinor: 29000,
        currency: 'ILS',
        paymentUrl: undefined,
        requestReference: 'REG-6',
        orderReference: 'ORD-6',
      },
      ['https://www.sehamlatino.co'],
    )
    expect(html).not.toContain('Complete payment')
    expect(html).not.toMatch(/<a[^>]*class="sl-cta"/)
  })

  it('preserves original checkout query parameters in email', () => {
    const { html } = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'Test User',
        serviceTitle: 'Private Lesson',
        totalMinor: 29000,
        currency: 'ILS',
        paymentUrl: 'https://pay.hyp.co.il/p/?Order=ORD-123&Amount=29000&Currency=ILS',
        requestReference: 'REG-7',
        orderReference: 'ORD-7',
      },
      ['https://www.sehamlatino.co'],
    )
    expect(html).toContain('Order=ORD-123')
    expect(html).toContain('Amount=29000')
    expect(html).toContain('Currency=ILS')
  })

  it('two different orders: each email contains only its own payment URL', () => {
    const order1Html = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'User 1',
        serviceTitle: 'Private Lesson',
        totalMinor: 29000,
        currency: 'ILS',
        paymentUrl: 'https://pay.hyp.co.il/p/?Order=ORD-1',
        requestReference: 'REG-1',
        orderReference: 'ORD-1',
      },
      ['https://www.sehamlatino.co'],
    ).html

    const order2Html = registrationPaymentRequiredTemplate(
      'en',
      {
        fullName: 'User 2',
        serviceTitle: 'Private Lesson',
        totalMinor: 18000,
        currency: 'ILS',
        paymentUrl: 'https://pay.hyp.co.il/p/?Order=ORD-2',
        requestReference: 'REG-2',
        orderReference: 'ORD-2',
      },
      ['https://www.sehamlatino.co'],
    ).html

    expect(order1Html).toContain('Order=ORD-1')
    expect(order1Html).not.toContain('Order=ORD-2')

    expect(order2Html).toContain('Order=ORD-2')
    expect(order2Html).not.toContain('Order=ORD-1')
  })
})
