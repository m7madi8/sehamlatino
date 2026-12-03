/**
 * Non-destructive: unauthenticated checkout session must be rejected.
 * Does not create orders or students.
 */
import { POST } from '../src/app/api/academy/v1/checkout/sessions/route.ts'

async function main() {
  const res = await POST(
    new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        'Idempotency-Key': 'auth-gate-smoke-unauth-1',
      },
      body: JSON.stringify({ courseSlug: 'bachata-lady-style', currency: 'ILS' }),
    }),
  )
  const body = (await res.json().catch(() => ({}))) as { code?: string; error?: string }
  console.log('UNAUTH_CHECKOUT_STATUS=', res.status)
  console.log('UNAUTH_CHECKOUT_CODE=', body.code || body.error || 'none')
  if (res.status !== 401) {
    console.log('VERDICT=failed — expected 401 for unauthenticated checkout')
    process.exitCode = 1
    return
  }
  console.log('VERDICT=ok — checkout sessions reject unauthenticated requests')
}

main().catch((err) => {
  console.error('VERDICT=failed', err instanceof Error ? err.message : err)
  process.exitCode = 1
})
