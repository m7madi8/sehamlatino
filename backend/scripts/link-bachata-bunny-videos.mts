/**
 * Links the 10 "Bachata Lady Style" lessons to their Bunny Stream videos (by sortOrder).
 * IDs come from seham-studio/dev/bachataladystyle.html. Idempotent.
 *
 * Run: PAYLOAD_MIGRATING=true npx tsx scripts/link-bachata-bunny-videos.mts
 */
import config from '../src/payload.config'
import { getPayload } from 'payload'

const COURSE_SLUG = 'bachata-lady-style'
const LIBRARY_ID = '745539'
const VIDEO_IDS = [
  '9978826c-1500-43f3-9292-fa1ec5813f5c',
  '54f2a435-71e6-4d14-9dbd-ebacd633a578',
  '582682d3-29c7-464a-8e22-6702c0be0dde',
  'eee55126-20e9-42fb-897e-a7e4def5f53a',
  'efd2145b-6d61-47fa-848f-4da9421f82c0',
  '8c53ea97-b122-4f6f-86e8-5943e4f2c24e',
  '2888f444-974e-4470-978f-78cb459cd751',
  '2b4faa7d-ea52-4827-bc12-1538d7eded6e',
  '733d4fe0-7261-4c7d-8fb4-627d18ebac0a',
  'e3cb5f5e-58bd-4bfd-ba67-22458cbb43d9',
]

const payload = await getPayload({ config: await config })

const course = await payload.find({
  collection: 'courses',
  where: { slug: { equals: COURSE_SLUG } },
  limit: 1,
  overrideAccess: true,
})
const courseId = course.docs[0]?.id
if (!courseId) throw new Error(`Course "${COURSE_SLUG}" not found`)

const lessons = await payload.find({
  collection: 'lessons',
  where: { course: { equals: courseId } },
  sort: 'sortOrder',
  limit: 100,
  depth: 0,
  overrideAccess: true,
})
if (lessons.docs.length !== VIDEO_IDS.length) {
  throw new Error(`Expected ${VIDEO_IDS.length} lessons, found ${lessons.docs.length}`)
}

for (const lesson of lessons.docs) {
  const videoId = VIDEO_IDS[lesson.sortOrder - 1]
  if (!videoId) throw new Error(`No video for lesson ${lesson.id} (sortOrder ${lesson.sortOrder})`)
  if (lesson.bunnyVideoId === videoId && lesson.bunnyLibraryId === LIBRARY_ID) {
    console.log(`= lesson ${lesson.id} #${lesson.sortOrder} already linked`)
    continue
  }
  await payload.update({
    collection: 'lessons',
    id: lesson.id,
    data: { bunnyVideoId: videoId, bunnyLibraryId: LIBRARY_ID },
    overrideAccess: true,
  })
  console.log(`✓ lesson ${lesson.id} #${lesson.sortOrder} → ${videoId}`)
}

process.exit(0)
