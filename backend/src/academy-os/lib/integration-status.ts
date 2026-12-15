import { getEnv } from '@/lib/env'
import { getGoogleOAuthConfig } from '@/lib/google-oauth'
import { emailProviderConfigured } from '@/services/transactional-email'
import { mediaIntegrationState } from '@/lib/media-storage'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'
import { describeHypWebhookResearchStatus } from '@/services/hyp/webhook'

/**
 * `configured` only means the required settings are present. Nothing here performs a live
 * check, so no row is ever reported as `externally_verified` on the strength of an env var.
 */
export type IntegrationState =
  | 'not_configured'
  | 'configured'
  | 'local_validated'
  | 'externally_verified'
  | 'unavailable'
  | 'failed'

type Bilingual = { ar: string; en: string }

export type IntegrationRow = {
  id: string
  name: Bilingual
  purpose: Bilingual
  state: IntegrationState
  detail: Bilingual
  /** Setting names to provide — never values. */
  settings?: string[]
}

export function buildIntegrationStatus(): IntegrationRow[] {
  const env = getEnv()
  const payment = getConfiguredPaymentProvider()
  const hypWebhook = describeHypWebhookResearchStatus()

  const postgresOk = Boolean(env.DATABASE_URL?.startsWith('postgres'))
  const bunnyMgmt = Boolean(env.BUNNY_LIBRARY_ID && env.BUNNY_API_KEY)
  const bunnySign = Boolean(env.BUNNY_TOKEN_AUTH_KEY)
  const google = Boolean(getGoogleOAuthConfig())
  const emailOk = emailProviderConfigured()
  const media = mediaIntegrationState(env)
  const worker = Boolean(env.NOTIFICATION_WORKER_SECRET)

  return [
    {
      id: 'postgres',
      name: { ar: 'قاعدة البيانات', en: 'Database' },
      purpose: { ar: 'تخزين الطالبات والكورسات والطلبات.', en: 'Stores students, courses and orders.' },
      state: postgresOk ? 'configured' : 'unavailable',
      detail: postgresOk
        ? { ar: 'PostgreSQL مُعرّفة — هذه الصفحة تُقرأ منها الآن.', en: 'PostgreSQL is set — this page is reading from it now.' }
        : { ar: 'لا يوجد رابط لقاعدة البيانات.', en: 'No database connection string is set.' },
      settings: postgresOk ? undefined : ['DATABASE_URI', 'DATABASE_URL'],
    },
    {
      id: 'media',
      name: { ar: 'تخزين الوسائط', en: 'Media storage' },
      purpose: { ar: 'صور الأغلفة والملفات المرفوعة.', en: 'Course covers and uploaded files.' },
      state: media === 'configured' ? 'configured' : media === 'local_only' ? 'local_validated' : 'not_configured',
      detail:
        media === 'configured'
          ? { ar: 'تخزين كائنات مُعرّف — لم يُختبر الرفع من هنا.', en: 'Object storage is set — uploads were not tested from here.' }
          : media === 'local_only'
            ? { ar: 'تخزين محلي للتطوير فقط — غير مناسب للإنتاج.', en: 'Local disk storage for development only — not suitable for production.' }
            : { ar: 'لم يُهيّأ تخزين متوافق مع S3.', en: 'No S3-compatible storage is set up.' },
      settings: media === 'configured' ? undefined : ['MEDIA_STORAGE_MODE=s3', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'],
    },
    {
      id: 'bunny-mgmt',
      name: { ar: 'Bunny Stream — الإدارة', en: 'Bunny Stream — management' },
      purpose: { ar: 'مزامنة مدة الفيديو وحالته للدروس.', en: 'Syncs lesson video duration and status.' },
      state: bunnyMgmt ? 'configured' : 'not_configured',
      detail: bunnyMgmt
        ? { ar: 'المكتبة ومفتاح الإدارة مُعرّفان — استخدمي «مزامنة» في الدرس للتحقق.', en: 'Library and management key are set — use “Sync” on a lesson to check.' }
        : { ar: 'لا يمكن مزامنة بيانات الفيديو بدون هذه الإعدادات.', en: 'Video metadata cannot be synced without these settings.' },
      settings: bunnyMgmt ? undefined : ['BUNNY_LIBRARY_ID', 'BUNNY_API_KEY'],
    },
    {
      id: 'bunny-playback',
      name: { ar: 'Bunny Stream — التشغيل', en: 'Bunny Stream — playback' },
      purpose: { ar: 'روابط تشغيل موقّعة ومحمية للطالبات.', en: 'Signed, protected playback links for students.' },
      state: bunnySign ? 'configured' : 'not_configured',
      detail: bunnySign
        ? { ar: 'مفتاح التوقيع مُعرّف — وجوده لا يعني أن التشغيل اختُبر.', en: 'Signing key is set — this does not mean playback was tested.' }
        : { ar: 'لن تُعرض الفيديوهات المحمية بدون مفتاح التوقيع.', en: 'Protected videos cannot play without the signing key.' },
      settings: bunnySign ? undefined : ['BUNNY_TOKEN_AUTH_KEY'],
    },
    {
      id: 'google',
      name: { ar: 'تسجيل الدخول عبر Google', en: 'Google sign-in' },
      purpose: { ar: 'دخول الطالبات بحساب Google.', en: 'Lets students sign in with Google.' },
      state: google ? 'configured' : 'not_configured',
      detail: google
        ? { ar: 'بيانات التطبيق مُعرّفة — لم يُختبر الدخول من هنا.', en: 'App credentials are set — sign-in was not tested from here.' }
        : { ar: 'زر Google لن يعمل للطالبات.', en: 'The Google button will not work for students.' },
      settings: google ? undefined : ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    },
    {
      id: 'email',
      name: { ar: 'البريد المعاملاتي', en: 'Transactional email' },
      purpose: { ar: 'رسائل التأكيد وإعادة تعيين كلمة المرور والهدايا.', en: 'Confirmations, password resets and gift emails.' },
      state: emailOk ? 'configured' : 'not_configured',
      detail: emailOk
        ? {
            ar: `المزوّد: ${env.EMAIL_PROVIDER ?? '—'} — راجعي صفحة الإشعارات لحالة الإرسال الفعلية.`,
            en: `Provider: ${env.EMAIL_PROVIDER ?? '—'} — see Notifications for actual delivery results.`,
          }
        : { ar: 'تبقى الرسائل في قائمة الانتظار ولا تُرسل.', en: 'Emails stay queued and are not sent.' },
      settings: emailOk ? undefined : ['EMAIL_PROVIDER', 'EMAIL_FROM'],
    },
    {
      id: 'notification-worker',
      name: { ar: 'عامل الإشعارات', en: 'Notification worker' },
      purpose: { ar: 'يرسل رسائل البريد المنتظرة على دفعات.', en: 'Sends queued emails in the background.' },
      state: worker ? 'configured' : 'not_configured',
      detail: worker
        ? { ar: 'المفتاح مُعرّف — يحتاج إلى جدولة دورية ليعمل.', en: 'Secret is set — it still needs a scheduled job to run.' }
        : { ar: 'لن تُعالج الرسائل المنتظرة تلقائياً.', en: 'Queued emails will not be processed automatically.' },
      settings: worker ? undefined : ['NOTIFICATION_WORKER_SECRET'],
    },
    {
      id: 'payment',
      name: { ar: 'بوابة الدفع', en: 'Payment gateway' },
      purpose: { ar: 'استلام مدفوعات الكورسات والهدايا والتحقق منها.', en: 'Collects and verifies course and gift payments.' },
      state: payment === 'unconfigured' ? 'not_configured' : 'configured',
      detail:
        payment === 'unconfigured'
          ? { ar: 'لم يُربط مزوّد دفع — لا تُسجَّل مدفوعات حقيقية.', en: 'No payment provider is connected — no real payments are recorded.' }
          : payment === 'hyp'
            ? {
                ar: `Hyp Pay — التحقق عبر VERIFY بعد الإرجاع؛ لا Webhook رسمي موثّق لمنتج Pay (${hypWebhook.payProductDocumentedWebhook ? 'webhook' : 'VERIFY فقط'}).`,
                en: `Hyp Pay — VERIFY after redirect; no documented Pay product webhook (rely on ${hypWebhook.payProductDocumentedVerification}).`,
              }
            : {
                ar: `المزوّد المُعرّف: ${payment} — الشراء غير مُفعّل حتى يكتمل التكامل.`,
                en: `Configured provider: ${payment} — checkout stays disabled until the integration is complete.`,
              },
      settings: payment === 'unconfigured' ? ['PAYMENT_PROVIDER', 'PAYMENT_API_KEY'] : undefined,
    },
  ]
}
