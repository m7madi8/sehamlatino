import type { DisplayCurrency } from '@/lib/catalog-currency'
import { escapeHtml } from '@/lib/escape-html'
import { invoiceFontFaceCss, invoiceLogoDataUri } from '@/invoice/embedded-assets'
import { invoiceDocumentCss } from '@/invoice/invoice-css'
import type { CommerceInvoiceDocument, InvoiceLocale } from '@/invoice/types'

export type InvoiceSheetStatus = 'paid' | 'partial' | 'unpaid'

function formatInvoiceDate(iso: string, locale: InvoiceLocale): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10)
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar' : 'en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Jerusalem',
    numberingSystem: 'latn',
  }).format(date)
}

function currencySymbol(currency: DisplayCurrency): string {
  if (currency === 'USD') return '$'
  if (currency === 'EUR') return '€'
  return '₪'
}

function formatMajor(minor: number): string {
  return (minor / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function moneyHtml(currency: DisplayCurrency, minor: number, negative = false): string {
  const sign = negative ? '−' : ''
  return `<bdi class="money" dir="ltr">${sign}<span class="cur">${currencySymbol(currency)}</span>${formatMajor(minor)}</bdi>`
}

function ltr(value: string): string {
  return `<bdi dir="ltr">${escapeHtml(value)}</bdi>`
}

function latinQty(quantity: number): string {
  if (Number.isInteger(quantity)) return String(quantity)
  return quantity.toLocaleString('en-US', { maximumFractionDigits: 4 })
}

export function resolveInvoiceSheetStatus(doc: CommerceInvoiceDocument): InvoiceSheetStatus {
  if (doc.paymentSettled || doc.balanceDueMinor <= 0) return 'paid'
  if (doc.amountPaidMinor > 0) return 'partial'
  return 'unpaid'
}

function labels(locale: InvoiceLocale) {
  if (locale === 'ar') {
    return {
      title: 'فاتورة',
      invoiceNo: 'رقم الفاتورة',
      issued: 'تاريخ الإصدار',
      orderRef: 'مرجع الطلب',
      billTo: 'العميلة',
      from: 'من',
      phone: 'الهاتف',
      location: 'العنوان',
      email: 'البريد الإلكتروني',
      taxId: 'الرقم الضريبي',
      idx: '#',
      item: 'البند',
      qty: 'الكمية',
      unit: 'سعر الوحدة',
      lineTotal: 'الإجمالي',
      subtotal: 'المجموع الفرعي',
      discount: 'الخصم',
      tax: 'الضريبة',
      total: 'الإجمالي المستحق',
      amountPaid: 'المبلغ المدفوع',
      balanceDue: 'الرصيد المتبقي',
      paid: 'مدفوعة بالكامل',
      partial: 'مدفوعة جزئياً',
      unpaid: 'غير مدفوعة',
      paidOn: 'تاريخ الدفع',
      dueOn: 'تاريخ الاستحقاق',
      method: 'طريقة الدفع',
      payRef: 'مرجع الدفع',
      footer: 'وثيقة إلكترونية من سهام لاتينو — للاحتفاظ بسجلاتكِ.',
      support: 'الدعم',
      print: 'طباعة',
      savePdf: 'تحميل PDF',
      back: 'العودة للأكاديمية',
      seller: 'SEHAM LATINO',
    }
  }
  return {
    title: 'Invoice',
    invoiceNo: 'Invoice number',
    issued: 'Issue date',
    orderRef: 'Order reference',
    billTo: 'Bill to',
    from: 'From',
    phone: 'Phone',
    location: 'Location',
    email: 'Email',
    taxId: 'Tax ID',
    idx: '#',
    item: 'Item',
    qty: 'Qty',
    unit: 'Unit price',
    lineTotal: 'Line total',
    subtotal: 'Subtotal',
    discount: 'Discount',
    tax: 'Tax',
    total: 'Total due',
    amountPaid: 'Amount paid',
    balanceDue: 'Balance due',
    paid: 'Paid in full',
    partial: 'Partially paid',
    unpaid: 'Unpaid',
    paidOn: 'Payment date',
    dueOn: 'Due date',
    method: 'Payment method',
    payRef: 'Payment reference',
    footer: 'Electronic invoice from Seham Latino — for your records.',
    support: 'Support',
    print: 'Print',
    savePdf: 'Download PDF',
    back: 'Back to academy',
    seller: 'SEHAM LATINO',
  }
}

function statusLabel(locale: InvoiceLocale, status: InvoiceSheetStatus): string {
  const L = labels(locale)
  if (status === 'paid') return L.paid
  if (status === 'partial') return L.partial
  return L.unpaid
}

function optionalAttr(visible: boolean): string {
  return visible ? '' : ' hidden'
}

export function renderCommerceInvoiceHtmlFromDocument(doc: CommerceInvoiceDocument): string {
  const dir = doc.locale === 'ar' ? 'rtl' : 'ltr'
  const lang = doc.locale
  const L = labels(doc.locale)
  const status = resolveInvoiceSheetStatus(doc)
  const issued = escapeHtml(formatInvoiceDate(doc.issuedAt, doc.locale))
  const paidOn = doc.paidAt ? escapeHtml(formatInvoiceDate(doc.paidAt, doc.locale)) : ''
  const showPaymentDate = Boolean(paidOn)
  const showDiscount = doc.discountMinor > 0
  const showTax = true
  const dueDate = ''
  const showDue = Boolean(dueDate) && (status === 'unpaid' || status === 'partial')
  const showPhone = Boolean(doc.customerPhone)
  const showLocation = Boolean(doc.customerLocation)
  const showSellerAddress = false
  const showSellerTaxId = false
  const showPayMethod = false
  const showPayRef = Boolean(doc.paymentReference)
  const showPay = showPaymentDate || showDue || showPayMethod || showPayRef

  const academyLink = doc.academyUrl
    ? `<a class="sl-btn sl-btn-ghost" href="${escapeHtml(doc.academyUrl)}">${escapeHtml(L.back)}</a>`
    : ''

  const toolbar = `<a class="sl-btn sl-btn-ghost" href="#" onclick="window.print();return false;">${escapeHtml(L.print)}</a>
      <a class="sl-btn" href="#" onclick="window.print();return false;">${escapeHtml(L.savePdf)}</a>
      ${academyLink}`

  const lineRows = doc.lineItems
    .map((row, index) => {
      return `<tr class="line">
        <td class="col-idx" data-field="idx">${latinQty(index + 1)}</td>
        <td class="col-item">
          <span class="item-name" data-field="item__name">${escapeHtml(row.description)}</span>
          <span class="item-sub" data-field="item__sub" hidden></span>
        </td>
        <td class="col-qty" data-field="qty">${latinQty(row.quantity)}</td>
        <td class="col-unit" data-field="unit_price">${moneyHtml(doc.currency, row.unitPriceMinor)}</td>
        <td class="col-total" data-field="line_total">${moneyHtml(doc.currency, row.lineTotalMinor)}</td>
      </tr>`
    })
    .join('')

  const emptyRow = `<tr class="line"><td colspan="5">${doc.locale === 'ar' ? '—' : '—'}</td></tr>`

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(L.title)} — ${escapeHtml(doc.invoiceNumber)}</title>
  <style>
${invoiceFontFaceCss()}
${invoiceDocumentCss()}
  </style>
</head>
<body>
  <div class="no-print sl-toolbar">${toolbar}</div>
  <article class="sheet" data-status="${status}">
    <header class="mast">
      <div class="brand">
        <img class="logo" src="${invoiceLogoDataUri()}" width="148" height="91" alt="Seham Latino" />
        <div class="seller">
          <div class="seller-name">${escapeHtml(L.seller)}</div>
          <div class="seller-note" data-field="seller_address"${optionalAttr(showSellerAddress)}></div>
          <div class="seller-note" data-field="seller_tax_id"${optionalAttr(showSellerTaxId)}></div>
        </div>
      </div>
      <div class="doc-head">
        <h1 class="doc-title">${escapeHtml(L.title)}</h1>
        <span class="status-pill" data-field="status_label">${escapeHtml(statusLabel(doc.locale, status))}</span>
      </div>
      <div class="meta">
        <div class="meta-item">
          <span class="k">${escapeHtml(L.invoiceNo)}</span>
          <span class="v" data-field="invoice_number">${ltr(doc.invoiceNumber)}</span>
        </div>
        <div class="meta-item">
          <span class="k">${escapeHtml(L.issued)}</span>
          <span class="v" data-field="issue_date">${issued}</span>
        </div>
        <div class="meta-item">
          <span class="k">${escapeHtml(L.orderRef)}</span>
          <span class="v" data-field="order_reference">${ltr(doc.orderReference)}</span>
        </div>
      </div>
    </header>

    <div class="content">
      <section class="parties">
        <div class="party">
          <h2>${escapeHtml(L.billTo)}</h2>
          <div class="name" data-field="customer_name">${escapeHtml(doc.customerName)}</div>
          <div class="contact" data-field="customer_email">${doc.customerEmail ? ltr(doc.customerEmail) : ''}</div>
          <div class="contact" data-field="customer_phone_row"${optionalAttr(showPhone)}>
            <span>${escapeHtml(L.phone)}: ${doc.customerPhone ? ltr(doc.customerPhone) : ''}</span>
          </div>
          <div class="contact" data-field="customer_location_row"${optionalAttr(showLocation)}>
            <span>${escapeHtml(L.location)}: ${doc.customerLocation ? escapeHtml(doc.customerLocation) : ''}</span>
          </div>
        </div>
        <div class="party">
          <h2>${escapeHtml(L.from)}</h2>
          <div class="name">${escapeHtml(L.seller)}</div>
          <div class="contact">${ltr(doc.supportEmail)}</div>
        </div>
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th class="col-idx">${escapeHtml(L.idx)}</th>
            <th class="col-item">${escapeHtml(L.item)}</th>
            <th class="col-qty">${escapeHtml(L.qty)}</th>
            <th class="col-unit">${escapeHtml(L.unit)}</th>
            <th class="col-total">${escapeHtml(L.lineTotal)}</th>
          </tr>
        </thead>
        <tbody>
          ${lineRows || emptyRow}
        </tbody>
      </table>

      <div class="close">
        <div class="totals-wrap">
          <table class="totals">
            <tbody>
              <tr>
                <th>${escapeHtml(L.subtotal)}</th>
                <td data-field="subtotal">${moneyHtml(doc.currency, doc.subtotalMinor)}</td>
              </tr>
              <tr class="is-discount" data-field="discount_row"${optionalAttr(showDiscount)}>
                <th>${escapeHtml(L.discount)}</th>
                <td data-field="discount">${moneyHtml(doc.currency, doc.discountMinor, true)}</td>
              </tr>
              <tr data-field="tax_row"${optionalAttr(showTax)}>
                <th>${escapeHtml(L.tax)}</th>
                <td data-field="tax">${moneyHtml(doc.currency, doc.taxMinor)}</td>
              </tr>
              <tr class="is-total">
                <th>${escapeHtml(L.total)}</th>
                <td data-field="total">${moneyHtml(doc.currency, doc.totalMinor)}</td>
              </tr>
              <tr>
                <th>${escapeHtml(L.amountPaid)}</th>
                <td data-field="paid">${moneyHtml(doc.currency, doc.amountPaidMinor)}</td>
              </tr>
              <tr>
                <th>${escapeHtml(L.balanceDue)}</th>
                <td data-field="balance">${moneyHtml(doc.currency, doc.balanceDueMinor)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <section class="pay"${optionalAttr(showPay)}>
          <div class="pay-row" data-field="payment_date_row"${optionalAttr(showPaymentDate)}>
            <span class="k">${escapeHtml(L.paidOn)}</span>
            <span class="v" data-field="payment_date">${paidOn}</span>
          </div>
          <div class="pay-row" data-field="payment_due_row"${optionalAttr(showDue)}>
            <span class="k">${escapeHtml(L.dueOn)}</span>
            <span class="v" data-field="payment_due"></span>
          </div>
          <div class="pay-row" data-field="payment_method_row"${optionalAttr(showPayMethod)}>
            <span class="k">${escapeHtml(L.method)}</span>
            <span class="v" data-field="payment_method"></span>
          </div>
          <div class="pay-row" data-field="payment_ref_row"${optionalAttr(showPayRef)}>
            <span class="k">${escapeHtml(L.payRef)}</span>
            <span class="v" data-field="payment_ref">${doc.paymentReference ? ltr(doc.paymentReference) : ''}</span>
          </div>
        </section>

        <footer class="foot">
          ${escapeHtml(L.footer)}<br />
          ${escapeHtml(L.support)}: <a href="mailto:${escapeHtml(doc.supportEmail)}">${ltr(doc.supportEmail)}</a>
        </footer>
      </div>
    </div>
  </article>
</body>
</html>`
}
