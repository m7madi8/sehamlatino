/**
 * Read-only: production facts for controlled Hyp E2E (amounts, URLs, flows).
 * Does not create charges or mutate data.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
const client = new pg.Client({ connectionString: dbUrl })
await client.connect()

const course = await client.query(`
  SELECT slug, status::text FROM courses WHERE slug = 'bachata-lady-style' LIMIT 1`)

const gift = await client.query(`
  SELECT slug FROM gift_products ORDER BY id LIMIT 3`)

const regPkg = await client.query(`
  SELECT code, percent_off, enabled FROM promo_codes WHERE upper(trim(code)) = 'LATINO5VIP' LIMIT 1`)

await client.end()

const base = 'https://www.sehamlatino.co'
const guide = {
  auditedAt: new Date().toISOString(),
  hypReturnUrl: `${base}/api/academy/v1/payment/hyp/return`,
  flows: [
    {
      id: 'recorded_course',
      studentUrls: {
        ar: `${base}/checkout.html`,
        en: `${base}/en/checkout.html`,
      },
      courseSlug: course.rows[0]?.slug ?? null,
      courseStatus: course.rows[0]?.status ?? null,
      postReturnPath: 'checkout.html (AR) or /en/checkout.html (EN)',
      verifyApi: 'GET /api/academy/v1/me/orders/{orderReference} (auth cookie)',
      passCriteria: [
        'return_invoked + return_processed with paid=true',
        'paymentVerificationStatus=verified and paymentSettled=true',
        'enrollment active for course; no registration return page',
      ],
    },
    {
      id: 'gift',
      studentUrls: { ar: `${base}/gift.html`, en: `${base}/en/gift.html` },
      giftProducts: gift.rows,
      postReturnPath: 'gift-payment-return.html',
      passCriteria: ['verified payment', 'gift fulfillment', 'gift return page'],
    },
    {
      id: 'studio_service',
      studentUrls: {
        ar: `${base}/seham-studio/registration-payment-return.html`,
        en: `${base}/en/seham-studio/registration-payment-return.html`,
      },
      note: 'Submit registration → staff approve → pay from registration payment link (not course checkout).',
      promoLatino5Vip: regPkg.rows[0] ?? null,
      postReturnPath: 'registration-payment-return.html',
      passCriteria: [
        'registration request paid',
        'no course checkout redirect',
        'no new course enrollment from studio_service order',
      ],
    },
  ],
  operatorChecksAfterEachPayment: [
    'Vercel logs: hyp-pay return_invoked / return_processed (order ref + codes only)',
    'One invoice row on order',
    'notification_outbox queued/sent (delivery may lag)',
  ],
}

console.log(JSON.stringify(guide, null, 2))