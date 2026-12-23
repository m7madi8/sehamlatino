/**
 * Local HTML + plain-text previews for transactional email templates (no send).
 * Output: backend/.email-previews/<type>_<locale>.{html,txt}
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { renderNotificationEmail } from '../src/email/templates/registry.js'
import type { NotificationType } from '../src/lib/gift-constants.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(__dirname, '..', '.email-previews')
const origins = ['https://www.sehamlatino.co', 'https://admin.sehamlatino.co']

const fixtures: Partial<Record<NotificationType, Record<string, unknown>>> = {
  order_confirmation: {
    customerName: 'ميرا Cohen',
    courseTitle: 'Bachata Lady Style',
    orderReference: 'SEA-2024-001',
    invoiceNumber: 'INV-1001',
    invoiceUrl: 'https://www.sehamlatino.co/api/academy/v1/invoices/sample-token',
    amountMinor: 33500,
    discountMinor: 0,
    currency: 'ILS',
  },
  course_access_granted: {
    customerName: 'Mira',
    courseTitle: 'Bachata Lady Style',
    libraryUrl: 'https://www.sehamlatino.co/en/library.html',
  },
  payment_confirmation: {
    customerName: 'Sam',
    orderReference: 'SEA-PAID-1',
    amountMinor: 50000,
    currency: 'ILS',
    productTitle: 'Private bundle',
    paidAt: new Date().toISOString(),
    invoiceUrl: 'https://www.sehamlatino.co/api/academy/v1/invoices/paid-token',
  },
  invoice_email: {
    customerName: 'ليان',
    invoiceNumber: 'INV-2002',
    invoiceUrl: 'https://www.sehamlatino.co/api/academy/v1/invoices/inv-token',
    orderReference: 'SEA-INV-1',
  },
  gift_delivery: {
    recipientName: 'صديقة',
    senderName: 'دانة',
    giftUrl: 'https://www.sehamlatino.co/gift/sample-page-token',
    giftMessage: 'كل عام وأنت بخير — استمتعي بالرقص!',
  },
  gift_purchase_confirmation: {
    customerName: 'Dana',
    recipientName: 'Mira',
    giftTitle: 'Online course gift',
    orderReference: 'GF-ORD-1',
    giftReference: 'GF-AAAA-BBBB',
    deliveredViaWhatsApp: true,
  },
  gift_redemption_confirmation: {
    courseTitle: 'Bachata Lady Style',
    libraryUrl: 'https://www.sehamlatino.co/library.html',
  },
  private_lesson_request_received: {
    fullName: 'נועה',
    offeringTitle: 'Private Bachata',
    sessionCount: 4,
    requestReference: 'PLR-100',
  },
  private_lesson_request_approved: {
    fullName: 'Noa',
    offeringTitle: 'Private Bachata',
    sessionCount: 4,
    finalPriceMinor: 120000,
    currency: 'ILS',
    agreementDetails: 'Weekly sessions, evenings only.',
    requestReference: 'PLR-101',
    paymentUrl: 'https://www.sehamlatino.co/checkout.html?order=PLR-101',
  },
  private_lesson_request_rejected: {
    fullName: 'Aya',
    offeringTitle: 'Private Salsa',
    requestReference: 'PLR-102',
    customerRejectionReason: 'Our schedule is full this month.',
    internalNotes: 'INTERNAL — must not appear',
  },
}

const freeOrderFixture: Record<string, unknown> = {
  orderReference: 'SEA-FREE-1',
  amountMinor: 0,
  discountMinor: 33500,
  currency: 'ILS',
  invoiceNumber: 'INV-FREE',
  invoiceUrl: 'https://www.sehamlatino.co/api/academy/v1/invoices/free-token',
  courseTitle: 'Promo course',
}

const activeTypes = Object.keys(fixtures) as NotificationType[]

function writePreview(type: string, locale: 'ar' | 'en', email: { html: string; text: string; subject: string }) {
  const base = `${type}_${locale}`
  fs.writeFileSync(path.join(outDir, `${base}.html`), email.html, 'utf8')
  fs.writeFileSync(
    path.join(outDir, `${base}.txt`),
    `Subject: ${email.subject}\n\n${email.text}`,
    'utf8',
  )
}

function main() {
  fs.mkdirSync(outDir, { recursive: true })
  let ok = 0
  let skipped = 0

  for (const type of activeTypes) {
    for (const locale of ['ar', 'en'] as const) {
      const payload = { ...fixtures[type] }
      const result = renderNotificationEmail(type, locale, payload, { allowedOrigins: origins })
      if (!result.ok) {
        console.warn(`SKIP ${type} ${locale}: ${result.reason}`)
        skipped += 1
        continue
      }
      writePreview(type, locale, result.email)
      ok += 1
    }
  }

  for (const locale of ['ar', 'en'] as const) {
    const result = renderNotificationEmail('order_confirmation', locale, freeOrderFixture, {
      allowedOrigins: origins,
    })
    if (result.ok) {
      writePreview('order_confirmation_100pct_discount', locale, result.email)
      ok += 1
    }
  }

  const index = path.join(outDir, 'index.html')
  const links = fs
    .readdirSync(outDir)
    .filter((f) => f.endsWith('.html') && f !== 'index.html')
    .sort()
    .map((f) => `<li><a href="${f}">${f}</a></li>`)
    .join('\n')
  fs.writeFileSync(
    index,
    `<!doctype html><html><head><meta charset="utf-8"><title>Seham email previews</title></head><body><h1>Email previews</h1><ul>${links}</ul></body></html>`,
    'utf8',
  )

  console.log(`Wrote ${ok} previews to ${outDir} (${skipped} skipped). Open index.html in a browser.`)
}

main()