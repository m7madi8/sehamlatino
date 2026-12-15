import { escapeHtml } from '@/lib/escape-html'
import type { DisplayCurrency } from '@/lib/catalog-currency'

export type CommerceInvoiceRenderInput = {
  locale: 'ar' | 'en'
  invoiceNumber: string
  orderReference: string
  customerName: string
  customerEmail: string
  amountMinor: number
  currency: DisplayCurrency
  issuedAt: string
}

function formatMoney(minor: number, currency: DisplayCurrency): string {
  return `${(minor / 100).toFixed(2)} ${currency}`
}

export function renderCommerceInvoiceHtml(input: CommerceInvoiceRenderInput): string {
  const dir = input.locale === 'ar' ? 'rtl' : 'ltr'
  const lang = input.locale === 'ar' ? 'ar' : 'en'
  const title = input.locale === 'ar' ? 'فاتورة' : 'Invoice'
  const issued = new Date(input.issuedAt).toISOString().slice(0, 10)

  const labels =
    input.locale === 'ar'
      ? {
          number: 'رقم الفاتورة',
          order: 'مرجع الطلب',
          customer: 'العميل',
          email: 'البريد',
          date: 'تاريخ الإصدار',
          amount: 'المبلغ',
        }
      : {
          number: 'Invoice number',
          order: 'Order reference',
          customer: 'Customer',
          email: 'Email',
          date: 'Issued',
          amount: 'Amount',
        }

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — ${escapeHtml(input.invoiceNumber)}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 2rem; color: #1a1a1a; line-height: 1.5; }
    h1 { font-size: 1.25rem; margin-bottom: 1.5rem; }
    table { border-collapse: collapse; width: 100%; max-width: 32rem; }
    th, td { text-align: ${input.locale === 'ar' ? 'right' : 'left'}; padding: 0.35rem 0; vertical-align: top; }
    th { font-weight: 600; padding-${input.locale === 'ar' ? 'left' : 'right'}: 1rem; white-space: nowrap; }
    .mono { font-family: ui-monospace, monospace; direction: ltr; display: inline-block; }
    footer { margin-top: 2rem; font-size: 0.85rem; color: #555; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)} — Seham Latino</h1>
  <table>
    <tr><th>${labels.number}</th><td class="mono">${escapeHtml(input.invoiceNumber)}</td></tr>
    <tr><th>${labels.order}</th><td class="mono">${escapeHtml(input.orderReference)}</td></tr>
    <tr><th>${labels.customer}</th><td>${escapeHtml(input.customerName)}</td></tr>
    <tr><th>${labels.email}</th><td class="mono">${escapeHtml(input.customerEmail)}</td></tr>
    <tr><th>${labels.date}</th><td class="mono">${escapeHtml(issued)}</td></tr>
    <tr><th>${labels.amount}</th><td class="mono">${escapeHtml(formatMoney(input.amountMinor, input.currency))}</td></tr>
  </table>
  <footer>Seham Latino — ${input.locale === 'ar' ? 'هذه وثيقة إلكترونية لأغراض السجلات.' : 'Electronic record for your files.'}</footer>
</body>
</html>`
}