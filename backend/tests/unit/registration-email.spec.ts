import { describe, expect, it } from 'vitest'

import { registrationPaymentRequiredTemplate } from '@/email/templates/registration-payment-required'
import { renderNotificationEmail } from '@/email/templates/registry'
import { registrationRequestReceivedTemplate } from '@/email/templates/registration-request-received'
import { parseSelectedPackageFromNotes } from '@/lib/registration-email-payload'
import { registrationNotificationEventReference } from '@/services/registration-notifications'

describe('registration email idempotency keys', () => {
  it('uses stable keys for received and initial approval', () => {
    expect(registrationNotificationEventReference('received', 'REG-1', 'initial')).toBe(
      'registration_request_received:REG-1:received',
    )
    expect(registrationNotificationEventReference('payment_link', 'REG-1', 'initial')).toBe(
      'registration_payment_link:REG-1:approval',
    )
  })

  it('manual resend uses distinct token', () => {
    expect(registrationNotificationEventReference('payment_link', 'REG-1', 'manual_resend', 't1')).toBe(
      'registration_payment_link:REG-1:resend:t1',
    )
  })
})

describe('registration email templates', () => {
  it('does not render a Ready to pay email without a valid Hyp checkout URL', () => {
    for (const paymentUrl of [undefined, 'https://pay.hyp.test/session/not-allowed']) {
      const result = renderNotificationEmail(
        'registration_payment_link',
        'en',
        { paymentUrl },
        { allowedOrigins: ['https://www.sehamlatino.co'] },
      )
      expect(result).toEqual({ ok: false, reason: 'registration_payment_url_not_ready' })
    }
  })

  it('received template has no payment CTA language', () => {
    const { subject, html, text } = registrationRequestReceivedTemplate('ar', {
      fullName: 'سلمى',
      serviceTitle: 'درس خاص',
      packageLabel: 'الدرس الواحد',
      requestReference: 'REG-1',
    })
    expect(subject).toContain('وصلنا')
    expect(html).not.toMatch(/إتمام الدفع/)
    expect(text).not.toMatch(/pay\.hyp/i)
    expect(html).toMatch(/بانتظار مراجعة سهام/)
    expect(html).not.toMatch(/سهام تراجع التفاصيل وتواصل معكِ لتأكيد السعر/)
  })

  it('approval template shows pricing and payment link', () => {
    const { subject, html } = registrationPaymentRequiredTemplate(
      'ar',
      {
        fullName: 'سلمى',
        serviceTitle: 'درس خاص',
        packageLabel: 'الدرس الواحد',
        subtotalMinor: 335_00,
        discountMinor: 331_65,
        totalMinor: 335,
        currency: 'ILS',
        promoCode: 'LATINO5VIP',
        paymentUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-TEMPLATE',
        requestReference: 'REG-1',
      },
      ['https://pay.hyp.co.il'],
    )
    expect(subject).toMatch(/تمت الموافقة/)
    expect(html).toMatch(/LATINO5VIP/)
    expect(html).toMatch(/إتمام الدفع/)
    expect(html).toContain('href="https://pay.hyp.co.il/p/?Order=MOCK-TEMPLATE"')
    expect(html).not.toMatch(/تأكيد السعر والمواعيد/)
  })

  it('reminder uses distinct subject', () => {
    const approval = registrationPaymentRequiredTemplate(
      'ar',
      { isReminder: false, paymentUrl: 'https://pay.hyp.co.il/p/?Order=TEST' },
      ['https://www.sehamlatino.co'],
    )
    const reminder = registrationPaymentRequiredTemplate(
      'ar',
      { isReminder: true, paymentUrl: 'https://pay.hyp.co.il/p/?Order=TEST' },
      ['https://www.sehamlatino.co'],
    )
    expect(reminder.subject).not.toBe(approval.subject)
    expect(reminder.subject).toMatch(/تذكير/)
  })

  it('uses the branded registration link in approval and reminder HTML and plain text', () => {
    const paymentUrl = `https://www.sehamlatino.co/pay/${'a'.repeat(64)}`
    for (const isReminder of [false, true]) {
      const result = registrationPaymentRequiredTemplate('en', { paymentUrl, isReminder }, ['https://www.sehamlatino.co'])
      expect(result.html).toContain(`href="${paymentUrl}"`)
      expect(result.text).toContain(paymentUrl)
      expect(result.html).not.toContain('pay.hyp.co.il')
      expect(result.text).not.toContain('pay.hyp.co.il')
    }
  })

  it('labels the approval email Ready to pay in the English subject', () => {
    const result = registrationPaymentRequiredTemplate(
      'en',
      { paymentUrl: `https://www.sehamlatino.co/pay/${'b'.repeat(64)}` },
      ['https://www.sehamlatino.co'],
    )
    expect(result.subject).toBe('Approved — Ready to pay')
  })
})

describe('parseSelectedPackageFromNotes', () => {
  it('parses Arabic package line', () => {
    expect(
      parseSelectedPackageFromNotes('الرزمة المختارة: الدرس الخاص الواحد [private-single]\nملاحظة'),
    ).toEqual({ packageLabel: 'الدرس الخاص الواحد', packageSlug: 'private-single' })
  })
})
