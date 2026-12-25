/**
 * Read-only: prove Salma underpriced registration order fails payment integrity guard (no DB writes).
 * Uses production DATABASE_URI from env (same logic as deployed VERIFY / hosted checkout).
 */
import config from '@/payload.config'
import { assertRegistrationOrderPaymentIntegrity } from '@/lib/registration-order-pricing'
import { loadOrderByReference } from '@/services/commerce-order'
import { RegistrationPaymentError } from '@/services/registration-payment'
import { getPayload } from 'payload'

const ORDER_REF = process.argv[2] || 'SEA-20261224-1D1BABACE3'

async function main() {
  const payload = await getPayload({ config: await config })
  const order = await loadOrderByReference(payload, ORDER_REF)
  if (!order) {
    console.log(JSON.stringify({ ok: false, reason: 'order_not_found', orderReference: ORDER_REF }))
    process.exit(1)
  }
  try {
    await assertRegistrationOrderPaymentIntegrity(payload, order)
    console.log(JSON.stringify({ ok: false, reason: 'guard_did_not_block', orderReference: ORDER_REF }))
    process.exit(1)
  } catch (err) {
    if (err instanceof RegistrationPaymentError) {
      console.log(
        JSON.stringify({
          ok: true,
          blocked: true,
          orderReference: ORDER_REF,
          code: err.code,
          totalMinor: order.totalMinor,
        }),
      )
      return
    }
    throw err
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})