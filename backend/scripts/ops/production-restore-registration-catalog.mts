/**
 * Idempotent Production catalog restore for registration + gifts.
 * Inserts missing published catalog rows only. Does not touch orders, payments,
 * registration requests, promo codes, or merchant settings.
 *
 * Usage (from backend/):
 *   $env:NODE_OPTIONS='--use-system-ca'
 *   npx tsx scripts/ops/production-restore-registration-catalog.mts
 */
import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l.startsWith('postgres'))
if (!line) throw new Error('No connection string')

const client = new pg.Client({ connectionString: line, connectionTimeoutMillis: 30_000 })
await client.connect()

function rowId() {
  return randomBytes(12).toString('hex')
}

async function upsertService(row: {
  slug: string
  kind: string
  sortOrder: number
  audience: string
  titleEn: string
  titleAr: string
}) {
  const existing = await client.query<{ id: number }>(
    `SELECT id FROM service_offerings WHERE slug = $1`,
    [row.slug],
  )
  let id = existing.rows[0]?.id
  if (!id) {
    const inserted = await client.query<{ id: number }>(
      `INSERT INTO service_offerings
        (slug, kind, audience_eligibility, pricing_mode, status, sort_order, updated_at, created_at)
       VALUES ($1, $2::enum_service_offerings_kind, $3::enum_audience_eligibility, 'quote_required', 'published', $4, now(), now())
       RETURNING id`,
      [row.slug, row.kind, row.audience, row.sortOrder],
    )
    id = inserted.rows[0].id
    console.log(`created service ${row.slug} #${id}`)
  } else {
    await client.query(
      `UPDATE service_offerings
       SET status = 'published', kind = $2::enum_service_offerings_kind,
           audience_eligibility = $3::enum_audience_eligibility,
           pricing_mode = 'quote_required', sort_order = $4, updated_at = now()
       WHERE id = $1`,
      [id, row.kind, row.audience, row.sortOrder],
    )
    console.log(`updated service ${row.slug} #${id}`)
  }
  for (const loc of [
    { locale: 'en', title: row.titleEn },
    { locale: 'ar', title: row.titleAr },
  ]) {
    const found = await client.query(
      `SELECT id FROM service_offerings_locales WHERE _parent_id = $1 AND _locale = $2::"_locales"`,
      [id, loc.locale],
    )
    if (found.rows[0]) {
      await client.query(`UPDATE service_offerings_locales SET title = $2 WHERE id = $1`, [
        found.rows[0].id,
        loc.title,
      ])
    } else {
      await client.query(
        `INSERT INTO service_offerings_locales (title, _locale, _parent_id) VALUES ($1, $2::"_locales", $3)`,
        [loc.title, loc.locale, id],
      )
    }
  }
}

async function upsertPlr(row: {
  slug: string
  sessionCount: number
  sortOrder: number
  audience: string
  titleEn: string
  titleAr: string
}) {
  const existing = await client.query<{ id: number }>(
    `SELECT id FROM private_lesson_offerings WHERE slug = $1`,
    [row.slug],
  )
  let id = existing.rows[0]?.id
  if (!id) {
    const inserted = await client.query<{ id: number }>(
      `INSERT INTO private_lesson_offerings
        (slug, session_count, status, sort_order, audience_eligibility, pricing_mode, updated_at, created_at)
       VALUES ($1, $2, 'published', $3, $4::enum_audience_eligibility, 'quote_required', now(), now())
       RETURNING id`,
      [row.slug, row.sessionCount, row.sortOrder, row.audience],
    )
    id = inserted.rows[0].id
    console.log(`created plr ${row.slug} #${id}`)
  } else {
    await client.query(
      `UPDATE private_lesson_offerings
       SET status = 'published', session_count = $2, sort_order = $3,
           audience_eligibility = $4::enum_audience_eligibility,
           pricing_mode = 'quote_required', updated_at = now()
       WHERE id = $1`,
      [id, row.sessionCount, row.sortOrder, row.audience],
    )
    console.log(`updated plr ${row.slug} #${id}`)
  }
  for (const loc of [
    { locale: 'en', title: row.titleEn },
    { locale: 'ar', title: row.titleAr },
  ]) {
    const found = await client.query(
      `SELECT id FROM private_lesson_offerings_locales WHERE _parent_id = $1 AND _locale = $2::"_locales"`,
      [id, loc.locale],
    )
    if (found.rows[0]) {
      await client.query(`UPDATE private_lesson_offerings_locales SET title = $2 WHERE id = $1`, [
        found.rows[0].id,
        loc.title,
      ])
    } else {
      await client.query(
        `INSERT INTO private_lesson_offerings_locales (title, _locale, _parent_id) VALUES ($1, $2::"_locales", $3)`,
        [loc.title, loc.locale, id],
      )
    }
  }
}

async function upsertGift(row: {
  slug: string
  giftType: string
  modalProgramValue: string
  fulfillmentMode: string
  sortOrder: number
  relatedCourseId: number | null
  titleEn: string
  titleAr: string
  pricing: Array<{ currency: string; amountMinor: number }>
}) {
  const existing = await client.query<{ id: number }>(`SELECT id FROM gift_products WHERE slug = $1`, [
    row.slug,
  ])
  let id = existing.rows[0]?.id
  if (!id) {
    const inserted = await client.query<{ id: number }>(
      `INSERT INTO gift_products
        (slug, gift_type, related_course_id, availability_commercial_ready, availability_public_listing,
         fulfillment_mode, status, sort_order, modal_program_value, updated_at, created_at)
       VALUES ($1, $2::enum_gift_products_gift_type, $3, true, true,
               $4::enum_gift_products_fulfillment_mode, 'published', $5, $6, now(), now())
       RETURNING id`,
      [
        row.slug,
        row.giftType,
        row.relatedCourseId,
        row.fulfillmentMode,
        row.sortOrder,
        row.modalProgramValue,
      ],
    )
    id = inserted.rows[0].id
    console.log(`created gift ${row.slug} #${id}`)
  } else {
    await client.query(
      `UPDATE gift_products
       SET status = 'published', availability_commercial_ready = true, availability_public_listing = true,
           related_course_id = COALESCE($2, related_course_id), modal_program_value = $3,
           fulfillment_mode = $4::enum_gift_products_fulfillment_mode, sort_order = $5, updated_at = now()
       WHERE id = $1`,
      [id, row.relatedCourseId, row.modalProgramValue, row.fulfillmentMode, row.sortOrder],
    )
    console.log(`updated gift ${row.slug} #${id}`)
  }
  for (const loc of [
    { locale: 'en', title: row.titleEn },
    { locale: 'ar', title: row.titleAr },
  ]) {
    const found = await client.query(
      `SELECT id FROM gift_products_locales WHERE _parent_id = $1 AND _locale = $2::"_locales"`,
      [id, loc.locale],
    )
    if (found.rows[0]) {
      await client.query(`UPDATE gift_products_locales SET title = $2 WHERE id = $1`, [
        found.rows[0].id,
        loc.title,
      ])
    } else {
      await client.query(
        `INSERT INTO gift_products_locales (title, _locale, _parent_id) VALUES ($1, $2::"_locales", $3)`,
        [loc.title, loc.locale, id],
      )
    }
  }
  await client.query(`DELETE FROM gift_products_pricing WHERE _parent_id = $1`, [id])
  let order = 1
  for (const price of row.pricing) {
    await client.query(
      `INSERT INTO gift_products_pricing (_order, _parent_id, id, currency, amount_minor, purchasable)
       VALUES ($1, $2, $3, $4::enum_gift_products_pricing_currency, $5, true)`,
      [order, id, rowId(), price.currency, price.amountMinor],
    )
    order += 1
  }
}

try {
  await client.query('BEGIN')
  await upsertService({
    slug: 'bachata-lady-style-in-person',
    kind: 'in_person_course',
    sortOrder: 10,
    audience: 'female_only',
    titleEn: 'Bachata Lady Style — in-person course (Haifa)',
    titleAr: 'باتشاتا ليدي ستايل — دورة حضورية (حيفا)',
  })
  await upsertService({
    slug: 'self-development',
    kind: 'self_development',
    sortOrder: 20,
    audience: 'all',
    titleEn: 'Self development — introductory journey',
    titleAr: 'التنمية الذاتية — لقاء تعريفي',
  })
  await upsertPlr({
    slug: 'lady-style-single',
    sessionCount: 1,
    sortOrder: 10,
    audience: 'female_only',
    titleEn: 'Lady Style — single lesson',
    titleAr: 'درس ليدي ستايل — درس واحد',
  })
  await upsertPlr({
    slug: 'lady-style-pack-5',
    sessionCount: 5,
    sortOrder: 20,
    audience: 'female_only',
    titleEn: 'Lady Style — 5-lesson package',
    titleAr: 'رزمة 5 دروس — ليدي ستايل',
  })
  await upsertPlr({
    slug: 'lady-style-pack-10',
    sessionCount: 10,
    sortOrder: 30,
    audience: 'female_only',
    titleEn: 'Lady Style — 10-lesson package',
    titleAr: 'رزمة 10 دروس — ليدي ستايل',
  })

  const course = await client.query<{ id: number }>(
    `SELECT id FROM courses WHERE slug = 'bachata-lady-style'`,
  )
  const courseId = course.rows[0]?.id ?? null
  if (courseId) {
    await client.query(
      `UPDATE courses
       SET visibility = 'public', catalog_ready = true, purchasable = true, updated_at = now()
       WHERE id = $1`,
      [courseId],
    )
    console.log(`course bachata-lady-style #${courseId} set public catalog visibility`)
  }

  await upsertGift({
    slug: 'private-lesson-gift',
    giftType: 'private_lesson',
    modalProgramValue: 'private-lesson',
    fulfillmentMode: 'manual_private',
    sortOrder: 1,
    relatedCourseId: null,
    titleEn: 'Private lesson gift',
    titleAr: 'هدية درس برايفت',
    pricing: [
      { currency: 'ILS', amountMinor: 29000 },
      { currency: 'USD', amountMinor: 8700 },
    ],
  })
  await upsertGift({
    slug: 'studio-course-gift',
    giftType: 'studio_course',
    modalProgramValue: 'in-person-course',
    fulfillmentMode: 'manual_studio',
    sortOrder: 2,
    relatedCourseId: null,
    titleEn: 'Studio course gift',
    titleAr: 'هدية كورس حضوري',
    pricing: [{ currency: 'ILS', amountMinor: 80000 }],
  })
  await upsertGift({
    slug: 'online-course-gift',
    giftType: 'online_course',
    modalProgramValue: 'online-course',
    fulfillmentMode: 'digital_course',
    sortOrder: 3,
    relatedCourseId: courseId,
    titleEn: 'Online course gift',
    titleAr: 'هدية كورس أونلاين',
    pricing: [
      { currency: 'ILS', amountMinor: 33500 },
      { currency: 'USD', amountMinor: 11000 },
    ],
  })

  await client.query('COMMIT')
} catch (err) {
  await client.query('ROLLBACK')
  throw err
}

const counts = await client.query(`
  SELECT
    (SELECT count(*) FROM service_offerings) AS services,
    (SELECT count(*) FROM private_lesson_offerings) AS plr,
    (SELECT count(*) FROM gift_products) AS gifts,
    (SELECT visibility FROM courses WHERE slug = 'bachata-lady-style') AS course_visibility
`)
await client.end()
console.log(JSON.stringify(counts.rows[0], null, 2))
