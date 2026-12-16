import {
  completionFromPlaybackEnd,
  computeCoursePercentComplete,
} from '@/lib/learning-progress-policy'
import { describe, expect, it } from 'vitest'

describe('learning progress policy', () => {
  it('computes course percent for 1/10, 5/10, and 10/10 lessons', () => {
    expect(computeCoursePercentComplete(1, 10)).toBe(10)
    expect(computeCoursePercentComplete(5, 10)).toBe(50)
    expect(computeCoursePercentComplete(10, 10)).toBe(100)
  })

  it('returns null when eligible count is zero', () => {
    expect(computeCoursePercentComplete(0, 0)).toBeNull()
  })

  it('marks playback ended near duration as complete', () => {
    expect(
      completionFromPlaybackEnd('ended', 'in_progress', 95, 95, 100),
    ).toBe(true)
    expect(
      completionFromPlaybackEnd('pause', 'in_progress', 99, 99, 100),
    ).toBe(false)
    expect(
      completionFromPlaybackEnd('ended', 'completed', 100, 100, 100),
    ).toBe(false)
  })

  it('rejects seek-only ended signals far from duration', () => {
    expect(
      completionFromPlaybackEnd('ended', 'not_started', 5, 5, 100),
    ).toBe(false)
  })
})