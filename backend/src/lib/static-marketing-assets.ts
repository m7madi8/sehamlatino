/**
 * Course and gift cover art served from `public/` (no object storage).
 * Extend `COURSE_COVER_BY_SLUG` when a course needs a dedicated static asset.
 */
export const DEFAULT_COURSE_COVER_PATH = '/img/course/course-hero-burgundy.png'

const COURSE_COVER_BY_SLUG: Record<string, { url: string; alt?: string }> = {
  'bachata-lady-style': {
    url: DEFAULT_COURSE_COVER_PATH,
    alt: 'Bachata Lady Style',
  },
}

export type PublicImageRef = { url: string; alt?: string } | null

export function resolveCourseCoverImage(slug: string, title?: string | null): PublicImageRef {
  const key = slug.trim()
  if (!key) return null
  const mapped = COURSE_COVER_BY_SLUG[key]
  if (mapped) {
    return { url: mapped.url, alt: mapped.alt ?? title ?? undefined }
  }
  return { url: DEFAULT_COURSE_COVER_PATH, alt: title ?? undefined }
}

export function resolveGiftCoverImage(
  giftSlug: string,
  relatedCourseSlug: string | null,
  title?: string | null,
): PublicImageRef {
  if (relatedCourseSlug) {
    return resolveCourseCoverImage(relatedCourseSlug, title)
  }
  void giftSlug
  return { url: DEFAULT_COURSE_COVER_PATH, alt: title ?? undefined }
}

/** Lesson syllabus thumbnails are optional; Bunny poster integration is out of scope for static-only media. */
export function resolveLessonThumbnail(): PublicImageRef {
  return null
}