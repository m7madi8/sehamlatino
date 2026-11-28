import { getEnv } from '@/lib/env'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'

export type IntegrationRow = {
  id: string
  labelAr: string
  labelEn: string
  state: 'unavailable' | 'configured' | 'not_configured' | 'verified'
  detail: string
}

export function buildIntegrationStatus(): IntegrationRow[] {
  const env = getEnv()
  const payment = getConfiguredPaymentProvider()

  const postgresOk = Boolean(env.DATABASE_URL?.startsWith('postgres'))
  const bunnyMgmt = Boolean(env.BUNNY_LIBRARY_ID && env.BUNNY_API_KEY)
  const bunnySign = Boolean(env.BUNNY_TOKEN_AUTH_KEY)
  const google = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
  const email = Boolean(env.EMAIL_PROVIDER && env.EMAIL_API_KEY)

  return [
    {
      id: 'postgres',
      labelAr: 'PostgreSQL',
      labelEn: 'PostgreSQL',
      state: postgresOk ? 'configured' : 'unavailable',
      detail: postgresOk ? 'اتصال قاعدة البيانات مُعرّف.' : 'DATABASE_URL مفقود.',
    },
    {
      id: 'bunny-mgmt',
      labelAr: 'Bunny Stream — إدارة',
      labelEn: 'Bunny Stream — management',
      state: bunnyMgmt ? 'configured' : 'not_configured',
      detail: bunnyMgmt
        ? 'مُعرّف — التحقق الحي من البث لم يُكتمل خارجياً.'
        : 'BUNNY_LIBRARY_ID / BUNNY_API_KEY غير مُهيّأة.',
    },
    {
      id: 'bunny-playback',
      labelAr: 'Bunny Stream — تشغيل',
      labelEn: 'Bunny Stream — playback signing',
      state: bunnySign ? 'configured' : 'not_configured',
      detail: bunnySign
        ? 'مُعرّف — التوقيع لا يعني اختبار تشغيل حي.'
        : 'BUNNY_TOKEN_AUTH_KEY غير مُهيّأ.',
    },
    {
      id: 'google',
      labelAr: 'Google OAuth',
      labelEn: 'Google OAuth',
      state: google ? 'configured' : 'not_configured',
      detail: google ? 'مُعرّف — التحقق الحي غير مُثبت.' : 'GOOGLE_CLIENT_ID / SECRET غير مُهيّأة.',
    },
    {
      id: 'email',
      labelAr: 'البريد المعاملاتي',
      labelEn: 'Transactional email',
      state: email ? 'configured' : 'not_configured',
      detail: email ? `المزوّد: ${env.EMAIL_PROVIDER}` : 'EMAIL_PROVIDER غير مُهيّأ.',
    },
    {
      id: 'payment',
      labelAr: 'بوابة الدفع',
      labelEn: 'Payment gateway',
      state: payment === 'unconfigured' ? 'not_configured' : 'configured',
      detail:
        payment === 'unconfigured'
          ? 'لم يُنفَّذ مزوّد الدفع — لا مدفوعات حقيقية.'
          : `المزوّد المُعرّف: ${payment} (التكامل غير مُفعّل للشراء).`,
    },
  ]
}