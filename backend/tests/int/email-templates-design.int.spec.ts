// @vitest-environment node
import { renderNotificationEmail } from '@/email/templates/registry'
import type { NotificationType } from '@/lib/gift-constants'
import { describe, expect, it } from 'vitest'

const origins = ['https://www.sehamlatino.co']

const samplePayloads: Partial<Record<NotificationType, Record<string, unknown>>> = {
  order_confirmation: {
    orderReference: 'O-1',
    amountMinor: 100,
    currency: 'ILS',
    invoiceNumber: 'INV-1',
    invoiceUrl: 'https://www.sehamlatino.co/api/academy/v1/invoices/t',
  },
  course_access_granted: {
    libraryUrl: 'https://www.sehamlatino.co/library.html',
    courseTitle: 'Course',
  },
  payment_confirmation: {
    orderReference: 'O-2',
    amountMinor: 100,
    currency: 'ILS',
  },
  invoice_email: {
    invoiceUrl: 'https://www.sehamlatino.co/api/academy/v1/invoices/t',
    invoiceNumber: 'INV-2',
  },
  gift_delivery: {
    giftUrl: 'https://www.sehamlatino.co/gift/' + 'a'.repeat(43),
    senderName: 'A',
  },
  gift_purchase_confirmation: { deliveredViaEmail: true, recipientName: 'B' },
  gift_redemption_confirmation: {
    libraryUrl: 'https://www.sehamlatino.co/library.html',
    courseTitle: 'C',
  },
  private_lesson_request_received: { requestReference: 'PLR-1' },
  private_lesson_request_approved: {
    finalPriceMinor: 1000,
    currency: 'ILS',
    paymentUrl: 'https://www.sehamlatino.co/pay',
  },
  private_lesson_request_rejected: {
    internalNotes: 'SECRET',
    customerRejectionReason: 'Sorry',
  },
}

const implemented: NotificationType[] = [
  'order_confirmation',
  'course_access_granted',
  'payment_confirmation',
  'invoice_email',
  'gift_delivery',
  'gift_purchase_confirmation',
  'gift_redemption_confirmation',
  'private_lesson_request_received',
  'private_lesson_request_approved',
  'private_lesson_request_rejected',
]

describe('Email template design suite', () => {
  for (const type of implemented) {
    for (const locale of ['ar', 'en'] as const) {
      it(`renders ${type} (${locale}) with html and text`, () => {
        const result = renderNotificationEmail(type, locale, samplePayloads[type] ?? {}, {
          allowedOrigins: origins,
        })
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.email.html.length).toBeGreaterThan(200)
        expect(result.email.text.length).toBeGreaterThan(50)
        expect(result.email.html).toContain('SEHAM LATINO')
        expect(result.email.html).toContain(locale === 'ar' ? 'dir="rtl"' : 'dir="ltr"')
        expect(result.email.html).not.toContain('SECRET')
      })
    }
  }

  it('formats English money as ILS prefix', () => {
    const result = renderNotificationEmail(
      'payment_confirmation',
      'en',
      {
        orderReference: 'X',
        amountMinor: 33500,
        currency: 'ILS',
      },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.text).toMatch(/ILS\s+335\.00/)
  })

  it('formats Arabic money with shekel symbol', () => {
    const result = renderNotificationEmail(
      'payment_confirmation',
      'ar',
      {
        orderReference: 'X',
        amountMinor: 33500,
        currency: 'ILS',
      },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.text).toContain('₪')
    expect(result.email.text).toContain('335.00')
  })

  it('escapes dynamic HTML in gift delivery message', () => {
    const result = renderNotificationEmail(
      'gift_delivery',
      'en',
      {
        giftMessage: '<img onerror=alert(1)>',
        giftUrl: 'https://www.sehamlatino.co/gift/' + 'b'.repeat(43),
      },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).toContain('&lt;img')
    expect(result.email.html).not.toMatch(/<img[^>]+onerror/i)
  })
})