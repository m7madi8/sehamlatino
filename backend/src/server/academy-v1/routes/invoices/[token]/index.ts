import { COMMERCE_INVOICES_COLLECTION, ORDERS_COLLECTION } from '@/lib/constants'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { renderCommerceInvoiceHtmlFromOrder } from '@/services/commerce-invoice-render'

type Params = Promise<{ token: string }>

export async function GET(_request: Request, context: { params: Params }) {
  const token = decodeURIComponent((await context.params).token ?? '').trim()
  if (!token || token.length < 16) {
    return new Response('Not found', { status: 404 })
  }

  const payload = await getPayloadInstance()
  const rows = await payload.find({
    collection: COMMERCE_INVOICES_COLLECTION,
    where: { accessToken: { equals: token } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const invoice = rows.docs[0]
  if (!invoice) return new Response('Not found', { status: 404 })

  const order =
    typeof invoice.order === 'object'
      ? invoice.order
      : await payload
          .findByID({ collection: ORDERS_COLLECTION, id: invoice.order, depth: 0, overrideAccess: true })
          .catch(() => null)
  if (!order || order.paymentStatus !== 'paid') {
    return new Response('Not found', { status: 404 })
  }

  const html = renderCommerceInvoiceHtmlFromOrder(order, {
    invoiceNumber: invoice.invoiceNumber,
    amountMinor: invoice.amountMinor,
    currency: invoice.currency,
    issuedAt: invoice.issuedAt,
    customerName: invoice.customerName ?? undefined,
    customerEmail: invoice.customerEmail ?? undefined,
  })

  if (!html) return new Response('Not found', { status: 404 })

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  })
}