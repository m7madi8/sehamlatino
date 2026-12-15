/**
 * Idempotent Bachata Lady Style ↔ Bunny Stream catalog sync.
 *
 * Usage:
 *   npx tsx scripts/sync-bachata-bunny-catalog.mts --dry-run
 *   npx tsx scripts/sync-bachata-bunny-catalog.mts --apply   # local Postgres only by default
 *
 * Neon development writes require BOTH:
 *   --apply --allow-neon-development
 * and will still refuse hosts that look like production naming.
 *
 * Never prints API keys. Does not create enrollments/orders/revenue.
 */
import { config as loadEnv } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
loadEnv({ path: resolve(root, '.env') })

import {
  BACHATA_BUNNY_LESSON_MAP,
  BACHATA_COURSE_SLUG,
  BACHATA_EXPECTED_TOTAL_DURATION_SECONDS,
  BACHATA_TOTAL_DURATION_SECONDS,
} from './lib/bachata-bunny-mapping.ts'

type Args = {
  dryRun: boolean
  apply: boolean
  allowNeonDevelopment: boolean
  skipBunnyVerify: boolean
}

function parseArgs(argv: string[]): Args {
  const dryRun = argv.includes('--dry-run') || !argv.includes('--apply')
  return {
    dryRun,
    apply: argv.includes('--apply'),
    allowNeonDevelopment: argv.includes('--allow-neon-development'),
    skipBunnyVerify: argv.includes('--skip-bunny-verify'),
  }
}

function pinLocalTestDbIfRequested(argv: string[]) {
  if (!argv.includes('--local-test-db')) return
  const url = 'postgresql://seham:seham_dev_change_me@127.0.0.1:55432/seham_latino_test'
  process.env.APP_ENV = process.env.APP_ENV === 'production' ? 'development' : process.env.APP_ENV || 'development'
  process.env.DATABASE_URL = url
  process.env.DATABASE_URI = url
  process.env.DATABASE_URL_UNPOOLED = url
  process.env.MEDIA_STORAGE_MODE = process.env.MEDIA_STORAGE_MODE || 'local'
}

function isNeonHost(hostname: string): boolean {
  return hostname.toLowerCase().endsWith('.neon.tech')
}

function isLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  return h === '127.0.0.1' || h === 'localhost' || h === '::1'
}

function curlJson(url: string, apiKey: string): { status: number; json: unknown } {
  const r = spawnSync(
    'curl.exe',
    ['-sS', '-w', '\n__HTTP__:%{http_code}', '-H', `AccessKey: ${apiKey}`, '-H', 'Accept: application/json', url],
    { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
  )
  if (r.error) throw r.error
  const parts = r.stdout.split('\n__HTTP__:')
  const body = parts[0]
  const status = Number((parts[1] || '').trim())
  let json: unknown = null
  try {
    json = JSON.parse(body)
  } catch {
    json = null
  }
  return { status, json }
}

function verifyBunnyInventory(libraryId: string, apiKey: string) {
  const list = curlJson(
    `https://video.bunnycdn.com/library/${libraryId}/videos?page=1&itemsPerPage=100&orderBy=date`,
    apiKey,
  )
  if (list.status !== 200 || !list.json || typeof list.json !== 'object') {
    throw new Error(`Bunny video list failed with HTTP ${list.status}`)
  }
  const body = list.json as { items?: unknown[]; totalItems?: number }
  const items = Array.isArray(body.items) ? body.items : []
  const byGuid = new Map<string, { length: number; status: number; title: string }>()
  for (const raw of items) {
    const v = raw as { guid?: string; length?: number; status?: number; title?: string }
    if (!v.guid) continue
    byGuid.set(v.guid, {
      length: typeof v.length === 'number' ? Math.round(v.length) : NaN,
      status: typeof v.status === 'number' ? v.status : -1,
      title: String(v.title || ''),
    })
  }

  const mismatches: string[] = []
  for (const row of BACHATA_BUNNY_LESSON_MAP) {
    const live = byGuid.get(row.bunnyVideoId)
    if (!live) {
      mismatches.push(`sortOrder ${row.sortOrder}: video ${row.bunnyVideoId} missing from library`)
      continue
    }
    if (live.status !== 4) {
      mismatches.push(`sortOrder ${row.sortOrder}: status ${live.status} (want Finished=4)`)
    }
    if (live.length !== row.durationSeconds) {
      mismatches.push(
        `sortOrder ${row.sortOrder}: duration ${live.length}s != expected ${row.durationSeconds}s`,
      )
    }
  }

  if (BACHATA_TOTAL_DURATION_SECONDS !== BACHATA_EXPECTED_TOTAL_DURATION_SECONDS) {
    mismatches.push(
      `mapping total ${BACHATA_TOTAL_DURATION_SECONDS} != expected ${BACHATA_EXPECTED_TOTAL_DURATION_SECONDS}`,
    )
  }

  return {
    httpStatus: list.status,
    libraryVideoCount: items.length,
    totalReported: body.totalItems ?? items.length,
    mismatches,
  }
}

async function main() {
  const argv = process.argv.slice(2)
  pinLocalTestDbIfRequested(argv)
  const args = parseArgs(argv)

  if (BACHATA_TOTAL_DURATION_SECONDS !== BACHATA_EXPECTED_TOTAL_DURATION_SECONDS) {
    throw new Error(
      `Internal mapping total ${BACHATA_TOTAL_DURATION_SECONDS} != ${BACHATA_EXPECTED_TOTAL_DURATION_SECONDS}`,
    )
  }

  const libraryId = process.env.BUNNY_LIBRARY_ID?.trim()
  const apiKey = process.env.BUNNY_API_KEY?.trim()
  if (!args.skipBunnyVerify) {
    if (!libraryId || !apiKey) {
      throw new Error('BUNNY_LIBRARY_ID and BUNNY_API_KEY are required for inventory verification.')
    }
    const verified = verifyBunnyInventory(libraryId, apiKey)
    console.log(
      JSON.stringify({
        phase: 'bunny_verify',
        http_status: verified.httpStatus,
        library_video_count: verified.libraryVideoCount,
        total_reported: verified.totalReported,
        mapping_rows: BACHATA_BUNNY_LESSON_MAP.length,
        total_duration_seconds: BACHATA_TOTAL_DURATION_SECONDS,
        mismatches: verified.mismatches,
      }),
    )
    if (verified.mismatches.length) {
      throw new Error(`Bunny inventory mismatch:\n${verified.mismatches.join('\n')}`)
    }
  } else {
    console.log(JSON.stringify({ phase: 'bunny_verify', skipped: true }))
  }

  // Import app after DB pin
  const { getEnv, resetEnvCacheForTests } = await import('../src/lib/env.ts')
  if (typeof resetEnvCacheForTests === 'function') {
    try {
      resetEnvCacheForTests()
    } catch {
      /* ignore outside test APP_ENV */
    }
  }
  // Re-pin after dotenv/config inside env module
  if (argv.includes('--local-test-db')) {
    const url = 'postgresql://seham:seham_dev_change_me@127.0.0.1:55432/seham_latino_test'
    process.env.DATABASE_URL = url
    process.env.DATABASE_URI = url
    process.env.DATABASE_URL_UNPOOLED = url
  }

  const env = getEnv()
  const dbUrl = env.DATABASE_URL
  const host = new URL(dbUrl).hostname
  const neon = isNeonHost(host)
  const local = isLocalHost(host)

  console.log(
    JSON.stringify({
      phase: 'target',
      host,
      neon,
      local,
      dry_run: args.dryRun || !args.apply,
      apply: args.apply,
      allow_neon_development: args.allowNeonDevelopment,
      course_slug: BACHATA_COURSE_SLUG,
    }),
  )

  if (args.apply && neon && !args.allowNeonDevelopment) {
    throw new Error(
      'Refusing Neon write: pass --allow-neon-development only after dry-run approval (development branch).',
    )
  }
  if (args.apply && neon && /prod|production/i.test(host)) {
    throw new Error('Refusing Neon host that looks like production.')
  }
  if (args.apply && !local && !neon) {
    throw new Error(`Refusing unknown database host for apply: ${host}`)
  }
  if (!args.apply) {
    console.log(JSON.stringify({ phase: 'plan', action: 'dry-run only — no database writes' }))
  }

  const { getPayload } = await import('payload')
  const config = (await import('../src/payload.config.ts')).default
  const payload = await getPayload({ config: await config })

  const courses = await payload.find({
    collection: 'courses',
    where: { slug: { equals: BACHATA_COURSE_SLUG } },
    limit: 1,
    overrideAccess: true,
  })
  const course = courses.docs[0]
  if (!course) {
    const message = `Course "${BACHATA_COURSE_SLUG}" not found. Run npm run seed:catalog first (preserves approved copy).`
    if (!args.apply || args.dryRun) {
      console.log(
        JSON.stringify({
          phase: 'plan_details',
          course_missing: true,
          prerequisite: 'npm run seed:catalog',
          then: 'npx tsx scripts/sync-bachata-bunny-catalog.mts --apply --allow-neon-development',
          mapping_rows: BACHATA_BUNNY_LESSON_MAP.length,
          total_duration_seconds: BACHATA_TOTAL_DURATION_SECONDS,
        }),
      )
      console.log(JSON.stringify({ phase: 'result', wrote: false, mode: 'dry-run', blocked: message }))
      process.exit(0)
    }
    throw new Error(message)
  }

  const lessons = await payload.find({
    collection: 'lessons',
    where: { course: { equals: course.id } },
    limit: 50,
    sort: 'sortOrder',
    overrideAccess: true,
    depth: 0,
  })

  const bySort = new Map<number, (typeof lessons.docs)[0]>()
  for (const lesson of lessons.docs) {
    const sort = Number(lesson.sortOrder)
    if (bySort.has(sort)) {
      throw new Error(`Duplicate lesson sortOrder ${sort} on course ${course.id}`)
    }
    bySort.set(sort, lesson)
  }

  if (bySort.size !== 10) {
    throw new Error(`Expected 10 lessons for ${BACHATA_COURSE_SLUG}, found ${bySort.size}`)
  }

  const plan = []
  for (const row of BACHATA_BUNNY_LESSON_MAP) {
    const lesson = bySort.get(row.sortOrder)
    if (!lesson) throw new Error(`Missing lesson sortOrder ${row.sortOrder}`)
    const currentId = (lesson.bunnyVideoId || '').trim()
    const currentDur =
      typeof lesson.durationSeconds === 'number' ? lesson.durationSeconds : null
    const needsUpdate =
      currentId !== row.bunnyVideoId ||
      currentDur !== row.durationSeconds ||
      lesson.videoConfigured !== true ||
      lesson.videoVerificationStatus !== 'verified'
    plan.push({
      lesson_id: lesson.id,
      sort_order: row.sortOrder,
      title: lesson.title,
      bunny_video_id: row.bunnyVideoId,
      duration_seconds: row.durationSeconds,
      needs_update: needsUpdate,
      previous_video_id_chars: currentId.length,
      previous_duration: currentDur,
    })
  }

  console.log(
    JSON.stringify({
      phase: 'plan_details',
      course_id: course.id,
      course_status: course.status,
      updates_needed: plan.filter((p) => p.needs_update).length,
      lessons: plan,
    }),
  )

  if (!args.apply || args.dryRun) {
    console.log(JSON.stringify({ phase: 'result', wrote: false, mode: 'dry-run' }))
    process.exit(0)
  }

  const verifiedAt = new Date().toISOString()
  let updated = 0
  let skipped = 0
  for (const row of BACHATA_BUNNY_LESSON_MAP) {
    const lesson = bySort.get(row.sortOrder)!
    const planned = plan.find((p) => p.sort_order === row.sortOrder)
    if (!planned?.needs_update) {
      skipped += 1
      continue
    }
    await payload.update({
      collection: 'lessons',
      id: lesson.id,
      data: {
        bunnyVideoId: row.bunnyVideoId,
        bunnyLibraryId: libraryId || lesson.bunnyLibraryId || undefined,
        durationSeconds: row.durationSeconds,
        videoVerificationStatus: 'verified',
        videoVerifiedAt: verifiedAt,
        // hooks set videoProvider / videoConfigured / configurationStatus from bunnyVideoId
      },
      overrideAccess: true,
    })
    updated += 1
  }

  // Re-read for verification
  const after = await payload.find({
    collection: 'lessons',
    where: { course: { equals: course.id } },
    limit: 50,
    sort: 'sortOrder',
    overrideAccess: true,
    depth: 0,
  })
  let total = 0
  const rows = []
  for (const lesson of after.docs) {
    const sort = Number(lesson.sortOrder)
    const expected = BACHATA_BUNNY_LESSON_MAP.find((r) => r.sortOrder === sort)
    const dur = typeof lesson.durationSeconds === 'number' ? lesson.durationSeconds : 0
    total += dur
    rows.push({
      lesson_id: lesson.id,
      sort_order: sort,
      bunny_video_id: lesson.bunnyVideoId,
      duration_seconds: lesson.durationSeconds,
      video_configured: lesson.videoConfigured,
      video_verification_status: lesson.videoVerificationStatus,
      match: Boolean(
        expected &&
          lesson.bunnyVideoId === expected.bunnyVideoId &&
          lesson.durationSeconds === expected.durationSeconds &&
          lesson.videoConfigured === true &&
          lesson.videoVerificationStatus === 'verified',
      ),
    })
  }

  const allMatch = rows.length === 10 && rows.every((r) => r.match) && total === BACHATA_EXPECTED_TOTAL_DURATION_SECONDS
  console.log(
    JSON.stringify({
      phase: 'result',
      wrote: true,
      updated,
      skipped,
      lesson_count: rows.length,
      total_duration_seconds: total,
      expected_total_duration_seconds: BACHATA_EXPECTED_TOTAL_DURATION_SECONDS,
      all_match: allMatch,
      lessons: rows,
    }),
  )
  if (!allMatch) process.exit(1)
  process.exit(0)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
