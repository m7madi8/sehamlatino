import { execSync } from 'node:child_process'
import pg from 'pg'

const orderRef = process.argv[2]?.trim()
if (!orderRef) {
  console.error('Usage: production-verify-invoice-pdf-readonly.mts <order_reference>')
  process.exit(1)
}

const origin = 'https://www.sehamlatino.co'
const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
const client = new pg.Client({ connectionString: line })
await client.connect()
const { rows } = await client.query(
  `SELECT i.access_token FROM commerce_invoices i
   JOIN orders o ON o.id = i.order_id
   WHERE o.order_reference = $1 LIMIT 1`,
  [orderRef],
)
await client.end()
const token = rows[0]?.access_token as string | undefined
if (!token) {
  console.log(JSON.stringify({ ok: false, reason: 'no_invoice' }))
  process.exit(1)
}

const htmlUrl = `${origin}/api/academy/v1/invoices/${encodeURIComponent(token)}`
const pdfUrl = `${htmlUrl}?download=pdf`
const htmlRes = await fetch(htmlUrl)
const htmlBuf = await htmlRes.arrayBuffer()
const pdfRes = await fetch(pdfUrl)
const pdfBuf = await pdfRes.arrayBuffer()
console.log(
  JSON.stringify({
    html: {
      ok: htmlRes.ok,
      httpStatus: htmlRes.status,
      contentType: htmlRes.headers.get('content-type'),
      bytes: htmlBuf.byteLength,
    },
    pdf: {
      ok: pdfRes.ok,
      httpStatus: pdfRes.status,
      contentType: pdfRes.headers.get('content-type'),
      bytes: pdfBuf.byteLength,
      pdfMagic: pdfBuf.byteLength >= 4 && new TextDecoder().decode(pdfBuf.slice(0, 4)) === '%PDF',
    },
  }),
)