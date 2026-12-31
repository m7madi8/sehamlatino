import { describe, expect, it } from 'vitest'

import { parseSupportRequestBody } from '@/lib/support-request-schema'

describe('support-request schema', () => {
  it('accepts only support fields', () => {
    const body = parseSupportRequestBody({
      category: 'payment',
      fullName: 'Test User',
      email: 'user@example.test',
      message: 'Need help with my last invoice please.',
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      honeypot: '',
    })
    expect(body.category).toBe('payment')
    expect(body.fullName).toBe('Test User')
    expect(body.whatsappE164).toBe('+972501234567')
  })

  it('rejects missing phone on support', () => {
    expect(() =>
      parseSupportRequestBody({
        category: 'payment',
        fullName: 'Test User',
        email: 'user@example.test',
        message: 'Need help with my last invoice please.',
        whatsappCountryCode: '',
        whatsappNationalNumber: '',
      }),
    ).toThrow(/required/i)
  })

  it('rejects registration promo payload', () => {
    expect(() =>
      parseSupportRequestBody({
        category: 'account',
        fullName: 'x',
        email: 'x@test.co',
        message: 'long enough message',
        promoCode: 'LATINO5',
      }),
    ).toThrow(/technical support/i)
  })

  it('rejects package and service slugs', () => {
    expect(() =>
      parseSupportRequestBody({
        category: 'library',
        fullName: 'x',
        email: 'x@test.co',
        message: 'long enough message',
        packageSlug: 'bachata',
        serviceKind: 'online_course',
        serviceSlug: 'bachata-lady-style',
      }),
    ).toThrow()
  })
})