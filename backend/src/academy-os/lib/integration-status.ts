import { getEnv } from '@/lib/env'
import { emailProviderConfigured } from '@/services/transactional-email'
import { mediaIntegrationState } from '@/lib/media-storage'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'

export type IntegrationState =
  | 'not_configured'
  | 'configured'
  | 'local_validated'
  | 'externally_verified'
  | 'unavailable'
  | 'failed'

export type IntegrationRow = {
  id: string
  labelAr: string
  labelEn: string
  state: IntegrationState
  detail: string
}

export function buildIntegrationStatus(): IntegrationRow[] {
  const env = getEnv()
  const payment = getConfiguredPaymentProvider()

  const postgresOk = Boolean(env.DATABASE_URL?.startsWith('postgres'))
  const bunnyMgmt = Boolean(env.BUNNY_LIBRARY_ID && env.BUNNY_API_KEY)
  const bunnySign = Boolean(env.BUNNY_TOKEN_AUTH_KEY)
  const google = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
  const emailOk = emailProviderConfigured()
  const media = mediaIntegrationState(env)
  const worker = Boolean(env.NOTIFICATION_WORKER_SECRET)

  return [
    {
      id: 'postgres',
      labelAr: 'PostgreSQL',
      labelEn: 'PostgreSQL',
      state: postgresOk ? 'configured' : 'unavailable',
      detail: postgresOk ? 'اتصال قاعدة البيانات مُعرّف.' : 'DATABASE_URL مفقود.',
    },
    {
      id: 'media',
      labelAr: 'تخزين الوسائط',
      labelEn: 'Media storage',
      state:
        media === 'configured'
          ? 'configured'
          : media === 'local_only'
            ? 'local_validated'
            : 'not_configured',
      detail:
        media === 'configured'
          ? `وضع ${env.MEDIA_STORAGE_MODE} — لم يُتحقق خارجياً بعد.`
          : media === 'local_only'
            ? 'تخزين محلي للتطوير فقط — غير مناسب للإنتاج.'
            : 'لم يُهيّأ تخزين كائنات S3-compatible.',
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
      state: emailOk ? 'configured' : 'not_configured',
      detail: emailOk
        ? `المزوّد: ${env.EMAIL_PROVIDER ?? 'unknown'}`
        : 'EMAIL_PROVIDER / EMAIL_FROM غير جاهز.',
    },
    {
      id: 'notification-worker',
      labelAr: 'عامل الإشعارات',
      labelEn: 'Notification worker',
      state: worker ? 'configured' : 'not_configured',
      detail: worker
        ? 'مُعرّف — يتطلب جدولة cron أو عملية worker.'
        : 'NOTIFICATION_WORKER_SECRET غير مُهيّأ.',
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