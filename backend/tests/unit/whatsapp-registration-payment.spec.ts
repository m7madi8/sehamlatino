// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { sendRegistrationWhatsAppTemplate } from '@/services/whatsapp-registration-payment'

describe('sendRegistrationWhatsAppTemplate (mocked Graph)', () => {
  it('returns sent when Graph accepts template', async () => {
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'test-token')
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '1001')
    vi.stubEnv('WHATSAPP_PAYMENT_TEMPLATE_NAME', 'seham_payment_link')

    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: 'wamid.unit' }] }),
    } as Response)

    const result = await sendRegistrationWhatsAppTemplate(
      {
        toE164: '+972501234567',
        templateName: 'seham_payment_link',
        languageCode: 'ar',
        bodyParameters: ['سارة', 'كورس', '₪100', 'https://pay.example/hyp'],
      },
      fetchFn,
    )

    expect(result.status).toBe('sent')
    expect(fetchFn).toHaveBeenCalledOnce()
    const body = JSON.parse(String(fetchFn.mock.calls[0]?.[1]?.body))
    expect(body.template.name).toBe('seham_payment_link')
    expect(body.template.components[0].parameters).toHaveLength(4)

    vi.unstubAllEnvs()
  })
})