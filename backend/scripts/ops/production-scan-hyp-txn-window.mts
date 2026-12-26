/**
 * Read-only: scan a Hyp txn id window via getToken for a merchant order ref (no DB writes).
 * Usage: production-scan-hyp-txn-window.mts <start_id> <end_id> <SEA-...>
 */
import { execSync } from 'node:child_process'

const start = Number(process.argv[2])
const end = Number(process.argv[3])
const orderNeedle = process.argv[4]?.trim()
if (!Number.isFinite(start) || !Number.isFinite(end) || !orderNeedle) {
  console.error('Usage: production-scan-hyp-txn-window.mts <start_id> <end_id> <order_reference>')
  process.exit(1)
}

process.env.APP_ENV = 'production'
process.env.SEHAM_DEPLOYMENT_MODE = 'production'
delete process.env.VERCEL_ENV

const { resetEnvCacheForTests } = await import('@/lib/env')
const { resetHypConfigCacheForTests } = await import('@/services/hyp')
const { hypPayGet } = await import('@/services/hyp/client')
const { getHypPayConfig } = await import('@/services/hyp/config')
const { parseHypQueryResponse } = await import('@/services/hyp/parser')

resetEnvCacheForTests()
resetHypConfigCacheForTests()
const cfg = getHypPayConfig()

const hits: Array<{ txnId: number; ccode: string; fild1: string; order: string; amount: string }> = []

for (let txnId = start; txnId <= end; txnId += 1) {
  const q = `action=getToken&Masof=${cfg.masof}&PassP=${cfg.apiPassp}&TransId=${txnId}&allowFalse=True`
  try {
    const res = await hypPayGet(`https://pay.hyp.co.il/p/?${q}`)
    const { params } = parseHypQueryResponse(res.text)
    const blob = `${params.Fild1 || ''} ${params.Order || ''} ${res.text}`
    if (blob.includes(orderNeedle)) {
      hits.push({
        txnId,
        ccode: params.CCode || '',
        fild1: params.Fild1 || '',
        order: params.Order || '',
        amount: params.Amount || '',
      })
    }
  } catch {
    // skip parse errors
  }
}

console.log(JSON.stringify({ orderNeedle, start, end, hits }, null, 2))
process.exit(hits.length ? 0 : 2)