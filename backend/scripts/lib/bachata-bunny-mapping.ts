/**
 * Authoritative Bachata Lady Style ↔ Bunny Stream video mapping.
 * Durations are live-verified Finished assets (seconds). Do not invent placeholders.
 */
export const BACHATA_COURSE_SLUG = 'bachata-lady-style' as const

export type BachataBunnyLessonMapping = {
  sortOrder: number
  bunnyVideoId: string
  durationSeconds: number
}

/** Lesson sortOrder 1–10 → Bunny GUID + duration (authoritative). */
export const BACHATA_BUNNY_LESSON_MAP: readonly BachataBunnyLessonMapping[] = [
  { sortOrder: 1, bunnyVideoId: '9978826c-1500-43f3-9292-fa1ec5813f5c', durationSeconds: 1283 },
  { sortOrder: 2, bunnyVideoId: '54f2a435-71e6-4d14-9dbd-ebacd633a578', durationSeconds: 1390 },
  { sortOrder: 3, bunnyVideoId: '582682d3-29c7-464a-8e22-6702c0be0dde', durationSeconds: 641 },
  { sortOrder: 4, bunnyVideoId: 'eee55126-20e9-42fb-897e-a7e4def5f53a', durationSeconds: 1434 },
  { sortOrder: 5, bunnyVideoId: 'efd2145b-6d61-47fa-848f-4da9421f82c0', durationSeconds: 1138 },
  { sortOrder: 6, bunnyVideoId: '8c53ea97-b122-4f6f-86e8-5943e4f2c24e', durationSeconds: 1298 },
  { sortOrder: 7, bunnyVideoId: '2888f444-974e-4470-978f-78cb459cd751', durationSeconds: 941 },
  { sortOrder: 8, bunnyVideoId: '2b4faa7d-ea52-4827-bc12-1538d7eded6e', durationSeconds: 1119 },
  { sortOrder: 9, bunnyVideoId: '733d4fe0-7261-4c7d-8fb4-627d18ebac0a', durationSeconds: 815 },
  { sortOrder: 10, bunnyVideoId: 'e3cb5f5e-58bd-4bfd-ba67-22458cbb43d9', durationSeconds: 655 },
] as const

export const BACHATA_TOTAL_DURATION_SECONDS = BACHATA_BUNNY_LESSON_MAP.reduce(
  (sum, row) => sum + row.durationSeconds,
  0,
)

/** Expected total: 10714 seconds. */
export const BACHATA_EXPECTED_TOTAL_DURATION_SECONDS = 10714
