import type { Payload } from 'payload'

import { LESSON_PROGRESS_COLLECTION, LESSONS_COLLECTION } from '@/lib/constants'
import {
  LESSON_COMPLETION_THRESHOLD,
  MAX_WATCH_DELTA_SECONDS,
  completionFromPlaybackEnd,
  computeCoursePercentComplete,
  type ProgressCompletionStatus,
} from '@/lib/learning-progress-policy'
import type { Course, Lesson, LessonProgress } from '@/payload-types'
import { EntitlementError, requireCourseEntitlement, requireLessonEntitlement } from '@/services/entitlement'

export type ProgressPublicDto = {
  lessonId: number
  courseId: number
  videoRevision: string
  lastPositionSeconds: number
  furthestPositionSeconds: number
  watchedSeconds: number
  completionStatus: ProgressCompletionStatus
  completedAt: string | null
  firstStartedAt: string | null
  lastWatchedAt: string | null
  updatedAt: string | null
  resumePositionSeconds: number | null
  durationSeconds: number | null
}

export type CourseProgressSummary = {
  courseId: number
  slug: string
  eligibleLessonCount: number
  completedLessonCount: number
  inProgressLessonCount: number
  startedLessonCount: number
  percentComplete: number | null
  lastWatchedLesson: { id: number; title: string; sortOrder: number } | null
  continueWatching: {
    lessonId: number
    title: string
    sortOrder: number
    resumePositionSeconds: number
    completionStatus: ProgressCompletionStatus
  } | null
  lessons: {
    lessonId: number
    sortOrder: number
    title: string
    completionStatus: ProgressCompletionStatus
    lastPositionSeconds: number
    resumePositionSeconds: number | null
    lastWatchedAt: string | null
  }[]
  completionThreshold: number
}

export function lessonVideoRevision(lesson: Lesson): string {
  const id = lesson.bunnyVideoId?.trim()
  if (id) return id
  return `lesson-${lesson.id}-unconfigured`
}

function parsePositiveSeconds(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null
  return Math.min(value, 86400 * 8)
}

function toIso(value: string | Date | null | undefined): string | null {
  if (!value) return null
  const d = typeof value === 'string' ? new Date(value) : value
  return Number.isFinite(d.getTime()) ? d.toISOString() : null
}

function resumePositionForRow(
  row: Pick<
    LessonProgress,
  'completionStatus' | 'lastPositionSeconds' | 'videoRevision'
  >,
  currentRevision: string,
): number | null {
  if (row.videoRevision !== currentRevision) return null
  if (row.completionStatus === 'completed') return null
  const pos = row.lastPositionSeconds ?? 0
  return pos > 3 ? pos : null
}

function computeCompletionStatus(
  current: ProgressCompletionStatus,
  watchedSeconds: number,
  furthestPositionSeconds: number,
  durationSeconds: number | null,
): { status: ProgressCompletionStatus; completedAt: Date | null } {
  if (current === 'completed') {
    return { status: 'completed', completedAt: null }
  }
  if (watchedSeconds <= 0 && furthestPositionSeconds <= 0) {
    return { status: 'not_started', completedAt: null }
  }

  let meetsThreshold = false
  if (durationSeconds != null && durationSeconds > 0) {
    const watchedRatio = watchedSeconds / durationSeconds
    const furthestRatio = furthestPositionSeconds / durationSeconds
    meetsThreshold =
      watchedRatio >= LESSON_COMPLETION_THRESHOLD &&
      furthestRatio >= LESSON_COMPLETION_THRESHOLD * 0.85
  }

  if (meetsThreshold) {
    return { status: 'completed', completedAt: new Date() }
  }
  return { status: 'in_progress', completedAt: null }
}

function mapProgressDto(row: LessonProgress, lesson: Lesson): ProgressPublicDto {
  const revision = lessonVideoRevision(lesson)
  const duration =
    typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0
      ? lesson.durationSeconds
      : null

  return {
    lessonId: lesson.id,
    courseId: typeof row.course === 'object' ? row.course.id : (row.course as number),
    videoRevision: row.videoRevision,
    lastPositionSeconds: row.lastPositionSeconds ?? 0,
    furthestPositionSeconds: row.furthestPositionSeconds ?? 0,
    watchedSeconds: row.watchedSeconds ?? 0,
    completionStatus: row.completionStatus as ProgressCompletionStatus,
    completedAt: toIso(row.completedAt),
    firstStartedAt: toIso(row.firstStartedAt),
    lastWatchedAt: toIso(row.lastWatchedAt),
    updatedAt: toIso(row.updatedAt),
    resumePositionSeconds: resumePositionForRow(row, revision),
    durationSeconds: duration,
  }
}

export async function findProgressRow(
  payload: Payload,
  studentId: number,
  lessonId: number,
): Promise<LessonProgress | null> {
  const found = await payload.find({
    collection: LESSON_PROGRESS_COLLECTION,
    where: {
      and: [{ student: { equals: studentId } }, { lesson: { equals: lessonId } }],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (found.docs[0] as LessonProgress | undefined) ?? null
}

/** One query for course lesson page — avoids N round-trips per lesson. */
export async function findProgressRowsForCourse(
  payload: Payload,
  studentId: number,
  courseId: number,
): Promise<Map<number, LessonProgress>> {
  const found = await payload.find({
    collection: LESSON_PROGRESS_COLLECTION,
    where: {
      and: [{ student: { equals: studentId } }, { course: { equals: courseId } }],
    },
    limit: 500,
    depth: 0,
    overrideAccess: true,
  })
  const map = new Map<number, LessonProgress>()
  for (const doc of found.docs) {
    const lessonRef = doc.lesson
    const lessonId =
      typeof lessonRef === 'object' && lessonRef && 'id' in lessonRef
        ? (lessonRef as { id: number }).id
        : typeof lessonRef === 'number'
          ? lessonRef
          : null
    if (lessonId != null) map.set(lessonId, doc as LessonProgress)
  }
  return map
}

export async function getLessonProgressDto(
  payload: Payload,
  studentId: number,
  lessonId: number,
  now = new Date(),
): Promise<ProgressPublicDto> {
  const { lesson } = await requireLessonEntitlement(payload, studentId, lessonId, now)
  const row = await findProgressRow(payload, studentId, lessonId)
  if (!row) {
    const revision = lessonVideoRevision(lesson)
    return {
      lessonId: lesson.id,
      courseId: typeof lesson.course === 'object' ? lesson.course.id : (lesson.course as number),
      videoRevision: revision,
      lastPositionSeconds: 0,
      furthestPositionSeconds: 0,
      watchedSeconds: 0,
      completionStatus: 'not_started',
      completedAt: null,
      firstStartedAt: null,
      lastWatchedAt: null,
      updatedAt: null,
      resumePositionSeconds: null,
      durationSeconds:
        typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0
          ? lesson.durationSeconds
          : null,
    }
  }
  return mapProgressDto(row, lesson)
}

export type ProgressUpsertBody = {
  lastPositionSeconds?: number
  durationSeconds?: number | null
  watchedDeltaSeconds?: number
  clientReportedAt: string
  playing?: boolean
  reason?: 'heartbeat' | 'pause' | 'ended' | 'seeked' | 'visibility' | 'unload'
  markCompleted?: boolean
}

export class ProgressValidationError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message)
  }
}

export async function markLessonManuallyCompleted(
  payload: Payload,
  studentId: number,
  lessonId: number,
  clientReportedAt: string,
  now = new Date(),
): Promise<ProgressPublicDto> {
  const clientAt = new Date(clientReportedAt)
  if (!Number.isFinite(clientAt.getTime())) {
    throw new ProgressValidationError('Invalid client timestamp.', 'validation_error')
  }

  const { lesson, course } = await requireLessonEntitlement(payload, studentId, lessonId, now)
  const revision = lessonVideoRevision(lesson)
  const lessonDuration =
    typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0
      ? lesson.durationSeconds
      : null

  const existing = await findProgressRow(payload, studentId, lessonId)
  if (existing?.completionStatus === 'completed' && existing.videoRevision === revision) {
    return mapProgressDto(existing, lesson)
  }

  const furthest =
    existing?.videoRevision === revision
      ? Math.max(existing.furthestPositionSeconds ?? 0, lessonDuration ?? 0)
      : lessonDuration ?? 0
  const lastPos =
    existing?.videoRevision === revision
      ? Math.max(existing.lastPositionSeconds ?? 0, lessonDuration ?? furthest)
      : lessonDuration ?? furthest

  const data = {
    student: studentId,
    course: course.id,
    lesson: lessonId,
    videoRevision: revision,
    lastPositionSeconds: lessonDuration != null ? lessonDuration : lastPos,
    furthestPositionSeconds: lessonDuration != null ? lessonDuration : furthest,
    watchedSeconds:
      lessonDuration != null
        ? Math.max(existing?.watchedSeconds ?? 0, lessonDuration * LESSON_COMPLETION_THRESHOLD)
        : Math.max(existing?.watchedSeconds ?? 0, furthest),
    completionStatus: 'completed' as const,
    completedAt: existing?.completedAt
      ? toIso(existing.completedAt)
      : now.toISOString(),
    firstStartedAt: existing?.firstStartedAt ? toIso(existing.firstStartedAt) : now.toISOString(),
    lastWatchedAt: now.toISOString(),
  }

  let saved: LessonProgress
  if (existing) {
    saved = (await payload.update({
      collection: LESSON_PROGRESS_COLLECTION,
      id: existing.id,
      data,
      overrideAccess: true,
    })) as LessonProgress
  } else {
    saved = (await payload.create({
      collection: LESSON_PROGRESS_COLLECTION,
      data,
      overrideAccess: true,
    })) as LessonProgress
  }

  return mapProgressDto(saved, lesson)
}

export async function upsertLessonProgress(
  payload: Payload,
  studentId: number,
  lessonId: number,
  body: ProgressUpsertBody,
  now = new Date(),
): Promise<ProgressPublicDto> {
  if (body.markCompleted === true) {
    return markLessonManuallyCompleted(payload, studentId, lessonId, body.clientReportedAt, now)
  }

  const lastPosition = parsePositiveSeconds(body.lastPositionSeconds)
  if (lastPosition == null) {
    throw new ProgressValidationError('Invalid playback position.', 'validation_error')
  }

  const clientAt = new Date(body.clientReportedAt)
  if (!Number.isFinite(clientAt.getTime())) {
    throw new ProgressValidationError('Invalid client timestamp.', 'validation_error')
  }
  if (clientAt.getTime() > now.getTime() + 120_000) {
    throw new ProgressValidationError('Invalid client timestamp.', 'validation_error')
  }

  const durationFromClient =
    body.durationSeconds == null ? null : parsePositiveSeconds(body.durationSeconds)

  const deltaRaw = body.watchedDeltaSeconds == null ? 0 : parsePositiveSeconds(body.watchedDeltaSeconds)
  const watchDelta = deltaRaw == null ? 0 : Math.min(deltaRaw, MAX_WATCH_DELTA_SECONDS)

  const { lesson, course } = await requireLessonEntitlement(payload, studentId, lessonId, now)
  const courseId = course.id
  const revision = lessonVideoRevision(lesson)
  const lessonDuration =
    durationFromClient ??
    (typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0
      ? lesson.durationSeconds
      : null)

  if (lessonDuration != null && lastPosition > lessonDuration + 5) {
    throw new ProgressValidationError('Position exceeds lesson duration.', 'validation_error')
  }

  const existing = await findProgressRow(payload, studentId, lessonId)
  const storedUpdatedAt = existing?.updatedAt ? new Date(existing.updatedAt).getTime() : 0
  if (storedUpdatedAt > clientAt.getTime() + 500) {
    const lessonRef = lesson
    return existing
      ? mapProgressDto(existing, lessonRef)
      : getLessonProgressDto(payload, studentId, lessonId, now)
  }

  const revisionChanged = Boolean(existing && existing.videoRevision !== revision)
  let furthest = revisionChanged ? 0 : (existing?.furthestPositionSeconds ?? 0)
  let watched = revisionChanged ? 0 : (existing?.watchedSeconds ?? 0)
  let lastPos = revisionChanged ? 0 : lastPosition

  if (!revisionChanged) {
    furthest = Math.max(furthest, lastPosition)
    if (existing) {
      lastPos = Math.max(existing.lastPositionSeconds ?? 0, lastPosition)
      if (lessonDuration != null) lastPos = Math.min(lastPos, lessonDuration)
    }
    if (watchDelta > 0) watched = Math.min(watched + watchDelta, lessonDuration ?? watched + watchDelta)
    if (lessonDuration != null) {
      furthest = Math.min(furthest, lessonDuration)
      watched = Math.min(watched, lessonDuration)
      lastPos = Math.min(lastPosition, lessonDuration)
    }
  } else {
    lastPos = lastPosition
    furthest = lastPosition
    if (watchDelta > 0) watched = watchDelta
  }

  const priorStatus = (existing?.completionStatus as ProgressCompletionStatus) ?? 'not_started'
  let completionStatus = priorStatus
  let completedAt: string | null | undefined = existing?.completedAt
    ? toIso(existing.completedAt)
    : null

  if (priorStatus !== 'completed' || !revisionChanged) {
    const evaluated = computeCompletionStatus(priorStatus, watched, furthest, lessonDuration)
    completionStatus = evaluated.status
    if (evaluated.completedAt) {
      completedAt = evaluated.completedAt.toISOString()
    }
    if (
      completionStatus !== 'completed' &&
      completionFromPlaybackEnd(body.reason, priorStatus, lastPos, furthest, lessonDuration)
    ) {
      if (lessonDuration != null && lessonDuration > 0) {
        lastPos = lessonDuration
        furthest = lessonDuration
        watched = Math.max(watched, lessonDuration * LESSON_COMPLETION_THRESHOLD)
      }
      completionStatus = 'completed'
      completedAt = now.toISOString()
    }
  } else if (revisionChanged && priorStatus === 'completed') {
    completionStatus = 'completed'
    completedAt = toIso(existing?.completedAt)
  }

  const firstStartedAt =
    existing?.firstStartedAt != null
      ? toIso(existing.firstStartedAt)
      : furthest > 0 || watched > 0
        ? now.toISOString()
        : null

  const data = {
    student: studentId,
    course: courseId,
    lesson: lessonId,
    videoRevision: revision,
    lastPositionSeconds: lastPos,
    furthestPositionSeconds: furthest,
    watchedSeconds: watched,
    completionStatus,
    completedAt: completionStatus === 'completed' ? completedAt ?? now.toISOString() : null,
    firstStartedAt,
    lastWatchedAt: now.toISOString(),
  }

  let saved: LessonProgress
  if (existing) {
    saved = (await payload.update({
      collection: LESSON_PROGRESS_COLLECTION,
      id: existing.id,
      data,
      overrideAccess: true,
    })) as LessonProgress
  } else {
    saved = (await payload.create({
      collection: LESSON_PROGRESS_COLLECTION,
      data,
      overrideAccess: true,
    })) as LessonProgress
  }

  return mapProgressDto(saved, lesson)
}

export async function listPublishedLessonsForCourse(
  payload: Payload,
  courseId: number,
  locale?: string,
): Promise<Lesson[]> {
  const lessons = await payload.find({
    collection: LESSONS_COLLECTION,
    where: {
      and: [{ course: { equals: courseId } }, { status: { equals: 'published' } }],
    },
    locale: locale as 'ar' | 'en' | undefined,
    sort: 'sortOrder',
    limit: 500,
    depth: 0,
    overrideAccess: true,
  })
  return lessons.docs as Lesson[]
}

export async function getCourseProgressSummary(
  payload: Payload,
  studentId: number,
  courseSlug: string,
  locale: 'ar' | 'en' = 'ar',
  now = new Date(),
): Promise<CourseProgressSummary> {
  const entitlement = await requireCourseEntitlement(payload, studentId, courseSlug, now)
  const lessons = await listPublishedLessonsForCourse(payload, entitlement.course.id, locale)
  const lessonIds = lessons.map((l) => l.id)

  const progressRows =
    lessonIds.length === 0
      ? []
      : (
          await payload.find({
            collection: LESSON_PROGRESS_COLLECTION,
            where: {
              and: [{ student: { equals: studentId } }, { lesson: { in: lessonIds } }],
            },
            limit: lessonIds.length,
            depth: 0,
            overrideAccess: true,
          })
        ).docs

  const byLesson = new Map<number, LessonProgress>()
  for (const row of progressRows) {
    const lid = typeof row.lesson === 'object' ? row.lesson.id : (row.lesson as number)
    byLesson.set(lid, row as LessonProgress)
  }

  let completed = 0
  let inProgress = 0
  let started = 0

  const lessonSummaries = lessons.map((lesson) => {
    const row = byLesson.get(lesson.id)
    const status = (row?.completionStatus as ProgressCompletionStatus) ?? 'not_started'
    if (status === 'completed') completed += 1
    if (status === 'in_progress') inProgress += 1
    if (status !== 'not_started') started += 1
    const revision = lessonVideoRevision(lesson)
    return {
      lessonId: lesson.id,
      sortOrder: lesson.sortOrder,
      title: lesson.title,
      completionStatus: status,
      lastPositionSeconds: row?.lastPositionSeconds ?? 0,
      resumePositionSeconds: row ? resumePositionForRow(row, revision) : null,
      lastWatchedAt: toIso(row?.lastWatchedAt),
    }
  })

  const eligible = lessons.length
  const percentComplete = computeCoursePercentComplete(completed, eligible)

  let lastWatchedRow: LessonProgress | null = null
  for (const row of progressRows as LessonProgress[]) {
    if (!row.lastWatchedAt) continue
    if (
      !lastWatchedRow ||
      new Date(row.lastWatchedAt).getTime() > new Date(lastWatchedRow.lastWatchedAt!).getTime()
    ) {
      lastWatchedRow = row
    }
  }

  let continueWatching: CourseProgressSummary['continueWatching'] = null
  const latestRow = lastWatchedRow
  if (latestRow) {
    const latestLessonId =
      typeof latestRow.lesson === 'object' ? latestRow.lesson.id : (latestRow.lesson as number)
    const lwLesson = lessons.find((l) => l.id === latestLessonId)
    if (lwLesson) {
      const revision = lessonVideoRevision(lwLesson)
      const resume = resumePositionForRow(latestRow, revision)
      const latestStatus = latestRow.completionStatus as ProgressCompletionStatus
      if (resume != null && latestStatus !== 'completed') {
        continueWatching = {
          lessonId: lwLesson.id,
          title: lwLesson.title,
          sortOrder: lwLesson.sortOrder,
          resumePositionSeconds: resume,
          completionStatus: latestStatus,
        }
      }
    }
  }
  if (!continueWatching) {
    const nextIncomplete = lessonSummaries.find((l) => l.completionStatus !== 'completed')
    if (nextIncomplete) {
      const lesson = lessons.find((l) => l.id === nextIncomplete.lessonId)
      if (lesson) {
        continueWatching = {
          lessonId: lesson.id,
          title: lesson.title,
          sortOrder: lesson.sortOrder,
          resumePositionSeconds: nextIncomplete.resumePositionSeconds ?? 0,
          completionStatus: nextIncomplete.completionStatus,
        }
      }
    }
  }

  const lastLessonMeta = lastWatchedRow
    ? lessons.find(
        (l) =>
          l.id ===
          (typeof lastWatchedRow!.lesson === 'object'
            ? lastWatchedRow!.lesson.id
            : (lastWatchedRow!.lesson as number)),
      )
    : null

  return {
    courseId: entitlement.course.id,
    slug: entitlement.course.slug,
    eligibleLessonCount: eligible,
    completedLessonCount: completed,
    inProgressLessonCount: inProgress,
    startedLessonCount: started,
    percentComplete,
    lastWatchedLesson: lastLessonMeta
      ? { id: lastLessonMeta.id, title: lastLessonMeta.title, sortOrder: lastLessonMeta.sortOrder }
      : null,
    continueWatching,
    lessons: lessonSummaries,
    completionThreshold: LESSON_COMPLETION_THRESHOLD,
  }
}

export type LibraryProgressSlice = {
  completedLessonCount: number
  eligibleLessonCount: number
  percentComplete: number | null
  lastWatchedLesson: { id: number; title: string } | null
  continueWatching: {
    lessonId: number
    title: string
    resumePositionSeconds: number
  } | null
}

export async function getLibraryProgressForCourse(
  payload: Payload,
  studentId: number,
  course: Course,
  locale: 'ar' | 'en',
): Promise<LibraryProgressSlice> {
  const summary = await getCourseProgressSummary(payload, studentId, course.slug, locale).catch((err) => {
    if (err instanceof EntitlementError && (err.status === 403 || err.code === 'enrollment_inactive')) {
      return null
    }
    throw err
  })
  if (!summary) {
    return {
      completedLessonCount: 0,
      eligibleLessonCount: 0,
      percentComplete: null,
      lastWatchedLesson: null,
      continueWatching: null,
    }
  }
  return {
    completedLessonCount: summary.completedLessonCount,
    eligibleLessonCount: summary.eligibleLessonCount,
    percentComplete: summary.percentComplete,
    lastWatchedLesson: summary.lastWatchedLesson
      ? { id: summary.lastWatchedLesson.id, title: summary.lastWatchedLesson.title }
      : null,
    continueWatching: summary.continueWatching
      ? {
          lessonId: summary.continueWatching.lessonId,
          title: summary.continueWatching.title,
          resumePositionSeconds: summary.continueWatching.resumePositionSeconds,
        }
      : null,
  }
}

export type LearningInsightsMetrics = {
  studentsWhoStarted: number
  completedLessonRecords: number
  courseCompletions: number
  recentlyActiveLearners: number
  avgCourseCompletionPercent: number | null
  continueLearningRows: number
}

export async function loadLearningInsightsMetrics(payload: Payload): Promise<LearningInsightsMetrics> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const [startedAgg, completedLessons, recentActive, inProgressRows] = await Promise.all([
    payload.find({
      collection: LESSON_PROGRESS_COLLECTION,
      where: { completionStatus: { not_equals: 'not_started' } },
      limit: 5000,
      depth: 0,
      overrideAccess: true,
    }),
    payload.count({
      collection: LESSON_PROGRESS_COLLECTION,
      where: { completionStatus: { equals: 'completed' } },
      overrideAccess: true,
    }),
    payload.find({
      collection: LESSON_PROGRESS_COLLECTION,
      where: { lastWatchedAt: { greater_than: since.toISOString() } },
      limit: 500,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: LESSON_PROGRESS_COLLECTION,
      where: { completionStatus: { equals: 'in_progress' } },
      limit: 0,
      pagination: false,
      overrideAccess: true,
    }),
  ])

  const studentIds = new Set<number>()
  for (const row of startedAgg.docs as LessonProgress[]) {
    const sid = typeof row.student === 'object' ? row.student.id : (row.student as number)
    studentIds.add(sid)
  }

  const recentStudentIds = new Set<number>()
  for (const row of recentActive.docs as LessonProgress[]) {
    const sid = typeof row.student === 'object' ? row.student.id : (row.student as number)
    recentStudentIds.add(sid)
  }

  const courseCompletions = await countStudentsWithFullCourseCompletion(payload)

  return {
    studentsWhoStarted: studentIds.size,
    completedLessonRecords: completedLessons.totalDocs,
    courseCompletions,
    recentlyActiveLearners: recentStudentIds.size,
    avgCourseCompletionPercent: null,
    continueLearningRows: inProgressRows.totalDocs,
  }
}

async function countStudentsWithFullCourseCompletion(payload: Payload): Promise<number> {
  const enrollments = await payload.find({
    collection: 'enrollments',
    where: { status: { equals: 'active' } },
    limit: 200,
    depth: 1,
    overrideAccess: true,
  })

  let full = 0
  for (const enrollment of enrollments.docs) {
    const course = enrollment.course
    if (!course || typeof course !== 'object') continue
    const studentId =
      typeof enrollment.student === 'object' ? enrollment.student.id : (enrollment.student as number)
    const lessons = await listPublishedLessonsForCourse(payload, course.id)
    if (!lessons.length) continue
    const lessonIds = lessons.map((l) => l.id)
    const done = await payload.count({
      collection: LESSON_PROGRESS_COLLECTION,
      where: {
        and: [
          { student: { equals: studentId } },
          { lesson: { in: lessonIds } },
          { completionStatus: { equals: 'completed' } },
        ],
      },
      overrideAccess: true,
    })
    if (done.totalDocs >= lessons.length) full += 1
  }
  return full
}