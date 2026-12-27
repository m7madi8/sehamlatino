import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const c = new pg.Client({ connectionString: line })
await c.connect()
const course = await c.query(`
  SELECT c.slug, cp.currency::text, cp.amount_minor, cp.enabled
  FROM courses c
  JOIN courses_pricing cp ON cp._parent_id = c.id
  WHERE c.slug = 'bachata-lady-style'`)
const gift = await c.query(`
  SELECT gp.slug, gpp.currency::text, gpp.amount_minor
  FROM gift_products gp
  JOIN gift_products_pricing gpp ON gpp._parent_id = gp.id
  WHERE gp.slug IN ('online-course-gift', 'studio-course-gift', 'private-lesson-gift')`)
await c.end()
console.log(JSON.stringify({ course, gift }, null, 2))