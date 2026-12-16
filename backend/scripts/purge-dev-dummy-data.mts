/**
 * Removes integration/e2e test data from the local dev database.
 * Keeps catalog courses, gift products, academy settings, and designated admin accounts.
 *
 * Run: npm run ops:purge-dev-dummy
 */
import 'dotenv/config'

import pg from 'pg'

const KEEP_COURSE_SLUGS = ['bachata-lady-style', 'esa-mujer-combination', 'son-de-amores-combination']
const designated = process.env.ACADEMY_OS_LOGIN_EMAIL?.trim().toLowerCase()
const KEEP_ADMIN_EMAILS = ['admin@seham.local', ...(designated ? [designated] : [])]

async function main() {
  if (process.env.APP_ENV === 'production') {
    throw new Error('[purge-dev-dummy] Refusing to run when APP_ENV=production.')
  }

  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('[purge-dev-dummy] DATABASE_URL is not set.')
  }

  const client = new pg.Client({ connectionString })
  await client.connect()

  const slugList = KEEP_COURSE_SLUGS.map((s) => `'${s.replace(/'/g, "''")}'`).join(', ')
  const adminList = KEEP_ADMIN_EMAILS.map((e) => `'${e.replace(/'/g, "''")}'`).join(', ')
  const junkCourse = `id NOT IN (SELECT id FROM courses WHERE slug IN (${slugList}))`

  const steps: { label: string; sql: string }[] = [
    { label: 'lesson_progress', sql: 'DELETE FROM lesson_progress' },
    { label: 'enrollments', sql: 'DELETE FROM enrollments' },
    { label: 'refunds', sql: 'DELETE FROM refunds' },
    { label: 'payments', sql: 'DELETE FROM payments' },
    { label: 'commerce_invoices', sql: 'DELETE FROM commerce_invoices' },
    { label: 'checkout_idempotency', sql: 'DELETE FROM checkout_idempotency' },
    { label: 'orders_items', sql: 'DELETE FROM orders_items' },
    { label: 'orders', sql: 'DELETE FROM orders' },
    { label: 'gift_vouchers', sql: 'DELETE FROM gift_vouchers' },
    { label: 'notification_outbox', sql: 'DELETE FROM notification_outbox' },
    { label: 'private_lesson_requests_status_history', sql: 'DELETE FROM private_lesson_requests_status_history' },
    { label: 'private_lesson_requests', sql: 'DELETE FROM private_lesson_requests' },
    { label: 'private_lesson_offerings_locales', sql: 'DELETE FROM private_lesson_offerings_locales' },
    { label: 'private_lesson_offerings', sql: 'DELETE FROM private_lesson_offerings' },
    { label: 'security_audit_logs', sql: 'DELETE FROM security_audit_logs' },
    { label: 'academy_rate_limits', sql: 'DELETE FROM academy_rate_limits' },
    { label: 'students_sessions', sql: 'DELETE FROM students_sessions' },
    { label: 'students', sql: 'DELETE FROM students' },
    {
      label: 'users_sessions (test admins)',
      sql: `DELETE FROM users_sessions WHERE _parent_id IN (SELECT id FROM users WHERE email NOT IN (${adminList}))`,
    },
    {
      label: 'users (test admins)',
      sql: `DELETE FROM users WHERE email NOT IN (${adminList})`,
    },
    { label: 'payload_locked_documents_rels', sql: 'DELETE FROM payload_locked_documents_rels' },
    { label: 'payload_locked_documents', sql: 'DELETE FROM payload_locked_documents' },
    {
      label: 'lessons_locales (junk courses)',
      sql: `DELETE FROM lessons_locales WHERE _parent_id IN (SELECT id FROM lessons WHERE course_id IS NULL OR course_id IN (SELECT id FROM courses WHERE ${junkCourse}))`,
    },
    {
      label: 'lessons (junk courses)',
      sql: `DELETE FROM lessons WHERE course_id IS NULL OR course_id IN (SELECT id FROM courses WHERE ${junkCourse})`,
    },
    {
      label: 'courses_pricing (junk courses)',
      sql: `DELETE FROM courses_pricing WHERE _parent_id IN (SELECT id FROM courses WHERE ${junkCourse})`,
    },
    {
      label: 'courses_locales (junk courses)',
      sql: `DELETE FROM courses_locales WHERE _parent_id IN (SELECT id FROM courses WHERE ${junkCourse})`,
    },
    {
      label: 'courses (test slugs)',
      sql: `DELETE FROM courses WHERE ${junkCourse}`,
    },
  ]

  try {
    await client.query('BEGIN')
    for (const step of steps) {
      const res = await client.query(step.sql)
      console.log(`[purge-dev-dummy] ${step.label}: ${res.rowCount ?? 0} rows`)
    }
    await client.query('COMMIT')
    console.log('[purge-dev-dummy] Done. Catalog + gift products + admin kept.')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
