/**
 * Local invoice HTML (+ optional PDF via Playwright). No DB, no email send.
 * Output: backend/.invoice-previews/
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import 'dotenv/config'

import type { CommerceInvoiceDocument } from '../src/invoice/types.js'
import { renderCommerceInvoiceHtmlForPreview } from '../src/services/commerce-invoice-render.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(__dirname, '..', '.invoice-previews')

function doc(partial: Partial<CommerceInvoiceDocument> & Pick<CommerceInvoiceDocument, 'locale'>): CommerceInvoiceDocument {
  const base: CommerceInvoiceDocument = {
    locale: partial.locale,
    invoiceNumber: 'INV-20261220-9001',
    orderReference: 'SEA-PREVIEW-001',
    issuedAt: '2026-12-20T10:00:00.000Z',
    customerName: partial.locale === 'ar' ? 'ميرا كوهين' : 'Mira Cohen',
    customerEmail: 'preview@example.test',
    currency: 'ILS',
    lineItems: [
      {
        description:
          partial.locale === 'ar'
            ? 'باشاتا ليدي ستايل — دورة مسجّلة كاملة'
            : 'Bachata Lady Style — Full online course',
        quantity: 1,
        unitPriceMinor: 33500,
        lineTotalMinor: 33500,
      },
    ],
    subtotalMinor: 33500,
    discountMinor: 0,
    taxMinor: 0,
    totalMinor: 33500,
    amountPaidMinor: 33500,
    balanceDueMinor: 0,
    paymentSettled: true,
    paidAt: '2026-12-20T10:05:00.000Z',
    logoUrl: process.env.FRONTEND_URL
      ? `${process.env.FRONTEND_URL.replace(/\/$/, '')}/img/brand/seham-logo-ink.png`
      : null,
    academyUrl: process.env.FRONTEND_URL?.replace(/\/$/, '') ?? null,
    supportEmail: 'support@sehamlatino.co',
  }
  return { ...base, ...partial }
}

const fixtures: { name: string; document: CommerceInvoiceDocument }[] = [
  { name: 'paid_full_en', document: doc({ locale: 'en' }) },
  { name: 'paid_full_ar', document: doc({ locale: 'ar' }) },
  {
    name: 'partial_discount_en',
    document: doc({
      locale: 'en',
      discountMinor: 5000,
      totalMinor: 28500,
      amountPaidMinor: 28500,
      invoiceNumber: 'INV-20261220-9002',
    }),
  },
  {
    name: 'free_100pct_ar',
    document: doc({
      locale: 'ar',
      subtotalMinor: 33500,
      discountMinor: 33500,
      totalMinor: 0,
      amountPaidMinor: 0,
      lineItems: [
        {
          description: 'دورة باشاتا ليدي ستايل',
          quantity: 1,
          unitPriceMinor: 33500,
          lineTotalMinor: 33500,
        },
      ],
      invoiceNumber: 'INV-20261220-9003',
    }),
  },
  {
    name: 'long_title_en',
    document: doc({
      locale: 'en',
      lineItems: [
        {
          description:
            'Gift — Online Course Access with Extended Title for Layout Stress Testing / هدية دورة أونلاين بعنوان طويل جداً للتأكد من التفاف النص',
          quantity: 1,
          unitPriceMinor: 24900,
          lineTotalMinor: 24900,
        },
      ],
      subtotalMinor: 24900,
      totalMinor: 24900,
      amountPaidMinor: 24900,
      invoiceNumber: 'INV-20261220-9004',
      orderReference: 'GF-PREVIEW-001',
    }),
  },
  {
    name: 'gift_product_ar',
    document: doc({
      locale: 'ar',
      lineItems: [
        {
          description: 'هدية — وصول لدورة أونلاين',
          quantity: 1,
          unitPriceMinor: 19900,
          lineTotalMinor: 19900,
        },
      ],
      subtotalMinor: 19900,
      totalMinor: 19900,
      amountPaidMinor: 19900,
      invoiceNumber: 'INV-20261220-9005',
    }),
  },
  {
    name: 'unpaid_ar',
    document: doc({
      locale: 'ar',
      paymentSettled: false,
      amountPaidMinor: 0,
      balanceDueMinor: 33500,
      paidAt: undefined,
      invoiceNumber: 'INV-20261220-9006',
    }),
  },
  {
    name: 'partial_pay_en',
    document: doc({
      locale: 'en',
      paymentSettled: false,
      amountPaidMinor: 10000,
      balanceDueMinor: 23500,
      paidAt: '2026-12-20T10:05:00.000Z',
      invoiceNumber: 'INV-20261220-9007',
    }),
  },
  {
    name: 'lines_24_en',
    document: doc({
      locale: 'en',
      invoiceNumber: 'INV-20261220-9008',
      lineItems: Array.from({ length: 24 }, (_, i) => ({
        description: `Group class credit ${i + 1}`,
        quantity: 1,
        unitPriceMinor: 1500,
        lineTotalMinor: 1500,
      })),
      subtotalMinor: 36000,
      totalMinor: 36000,
      amountPaidMinor: 36000,
    }),
  },
]

async function maybePdf(htmlPath: string, pdfPath: string) {
  try {
    const { chromium } = await import('@playwright/test')
    const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
    const page = await browser.newPage()
    const href = `file:///${htmlPath.replace(/\\/g, '/')}`
    await page.goto(href, { waitUntil: 'load' })
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    })
    await browser.close()
    return true
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn(`PDF skipped for ${path.basename(htmlPath)}: ${message}`)
    return false
  }
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true })
  const links: string[] = []
  let pdfCount = 0

  for (const { name, document } of fixtures) {
    const html = renderCommerceInvoiceHtmlForPreview(document)
    const htmlPath = path.join(outDir, `${name}.html`)
    fs.writeFileSync(htmlPath, html, 'utf8')
    links.push(`<li><a href="${name}.html">${name}.html</a></li>`)
    const pdfPath = path.join(outDir, `${name}.pdf`)
    if (await maybePdf(htmlPath, pdfPath)) {
      links.push(`<li><a href="${name}.pdf">${name}.pdf</a></li>`)
      pdfCount += 1
    }
  }

  fs.writeFileSync(
    path.join(outDir, 'index.html'),
    `<!doctype html><html><head><meta charset="utf-8"><title>Invoice previews</title></head><body>
<h1>Seham Latino — invoice previews</h1>
<p>Fixtures only — ${fixtures.length} HTML (${pdfCount} PDF via Playwright when available).</p>
<ul>${links.join('')}</ul>
</body></html>`,
    'utf8',
  )
  console.log(`Wrote ${fixtures.length} previews to ${outDir} (${pdfCount} PDF). Open index.html`)
}

main()