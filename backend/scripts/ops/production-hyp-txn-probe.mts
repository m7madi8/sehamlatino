/**
 * Probe Hyp APIs for a merchant txn id (read-only toward Seham DB).
 */
import { execSync } from 'node:child_process'

const txnId = process.argv[2]?.trim()
if (!txnId) {
  console.error('Usage: production-hyp-txn-probe.mts <hyp_txn_id>')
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
const probes = [
  `action=getToken&Masof=${cfg.masof}&PassP=${cfg.apiPassp}&TransId=${txnId}&allowFalse=True`,
  `action=APISign&What=VERIFY&Masof=${cfg.masof}&KEY=${cfg.apiKey}&PassP=${cfg.apiPassp}&Id=${txnId}`,
  `action=APISign&What=SIGN&Masof=${cfg.masof}&KEY=${cfg.apiKey}&PassP=${cfg.apiPassp}&TransId=${txnId}&type=EZCOUNT&ACTION=PrintHesh`,
  `action=GetTrans&Masof=${cfg.masof}&PassP=${cfg.apiPassp}&TransId=${txnId}`,
  `action=getTrans&Masof=${cfg.masof}&PassP=${cfg.apiPassp}&TransId=${txnId}`,
  `action=inquire&Masof=${cfg.masof}&PassP=${cfg.apiPassp}&TransId=${txnId}`,
]

const out: Array<{ probe: string; ok: boolean; text: string; params?: Record<string, string>; error?: string }> =
  []
for (const q of probes) {
  const label = q.replace(cfg.apiPassp, '[PassP]').replace(cfg.apiKey, '[KEY]')
  try {
    const res = await hypPayGet(`https://pay.hyp.co.il/p/?${q}`)
    let params: Record<string, string> = {}
    try {
      params = parseHypQueryResponse(res.text).params
    } catch (parseErr) {
      out.push({
        probe: label,
        ok: res.ok,
        text: res.text.slice(0, 800),
        error: parseErr instanceof Error ? parseErr.message : String(parseErr),
      })
      continue
    }
    out.push({
      probe: label,
      ok: res.ok,
      text: res.text.slice(0, 800),
      params,
    })
  } catch (err) {
    out.push({
      probe: label,
      ok: false,
      text: '',
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

console.log(JSON.stringify(out, null, 2))