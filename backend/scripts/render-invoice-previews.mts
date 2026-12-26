import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { buildCommerceInvoiceDocument } from '../src/invoice/build-document.ts'
import { renderCommerceInvoiceHtmlForPreview } from '../src/services/commerce-invoice-render.ts'
import { renderHtmlToPdfBuffer } from '../src/services/commerce-invoice-pdf.ts'

const outDir = path.resolve(process.cwd(), 'test-artifacts')
await mkdir(outDir, { recursive: true })

const samples = [
  {
    filename: 'invoice-preview-en.pdf',
    locale: 'en' as const,
    customerName: 'Maya Haddad, Long Customer Name',
    customerEmail: 'maya.haddad@example.test',
    customerSnapshot: {
      checkoutLocale: 'en',
      phoneE164: '+972501234567',
      location: '14 Long Street, Haifa, Northern District',
    },
    title: 'Bachata Lady Style — 12 month course access',
  },
  {
    filename: 'invoice-preview-ar.pdf',
    locale: 'ar' as const,
    customerName: 'ليان عبد الرحمن الخطيب',
    customerEmail: 'layan.khatib@example.test',
    customerSnapshot: {
      checkoutLocale: 'ar',
      phoneE164: '+972501234568',
      location: 'شارع طويل ١٤، حيفا، المنطقة الشمالية',
    },
    title: 'باقة دروس الباتشاتا — وصول لمدة ١٢ شهرًا',
  },
]

for (const sample of samples) {
  const doc = buildCommerceInvoiceDocument(
    {
      orderReference: sample.locale === 'ar' ? 'SEA-AR-TEST-01' : 'SEA-EN-TEST-01',
      subtotalMinor: 33500,
      discountMinor: 2500,
      taxMinor: 0,
      totalMinor: 31000,
      currency: 'ILS',
      paymentStatus: 'paid',
      paidAt: '2026-12-25T10:32:00.000Z',
      customerSnapshot: sample.customerSnapshot,
      items: [{ titleSnapshot: sample.title, quantity: 1, unitPriceMinor: 33500, lineTotalMinor: 33500 }],
    },
    {
      invoiceNumber: sample.locale === 'ar' ? 'INV-20261225-AR-TEST' : 'INV-20261225-EN-TEST',
      amountMinor: 31000,
      currency: 'ILS',
      issuedAt: '2026-12-25T10:32:00.000Z',
      customerName: sample.customerName,
      customerEmail: sample.customerEmail,
      paymentReference: `HYP-${sample.locale.toUpperCase()}-TEST-001`,
    },
  )
  if (!doc) throw new Error(`invoice_document_invalid:${sample.locale}`)
  const rendered = await renderHtmlToPdfBuffer(renderCommerceInvoiceHtmlForPreview(doc))
  if (!rendered.ok) throw new Error(`invoice_pdf_render_failed:${sample.locale}:${rendered.reason}`)
  await writeFile(path.join(outDir, sample.filename), rendered.buffer)
  console.log(`rendered ${path.join(outDir, sample.filename)} (${rendered.buffer.length} bytes)`)
}
