import { describe, expect, it } from 'vitest'

import {
  DEFAULT_COURSE_COVER_PATH,
  resolveCourseCoverImage,
  resolveGiftCoverImage,
} from '@/lib/static-marketing-assets'

describe('static marketing assets', () => {
  it('returns default cover for unknown slugs', () => {
    const cover = resolveCourseCoverImage('some-new-course', 'Title')
    expect(cover?.url).toBe(DEFAULT_COURSE_COVER_PATH)
    expect(cover?.alt).toBe('Title')
  })

  it('resolves gift cover from related course slug', () => {
    const cover = resolveGiftCoverImage('gift-mohamed', 'bachata-lady-style', 'Gift')
    expect(cover?.url).toBe(DEFAULT_COURSE_COVER_PATH)
  })
})