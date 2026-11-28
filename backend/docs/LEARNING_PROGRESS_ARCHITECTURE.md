# Learning progress architecture (Phase 10)

## Summary

Authoritative per-student lesson progress lives in PostgreSQL via Payload collection `lesson-progress`. Students read and write progress only through authenticated Academy REST routes under `/api/academy/v1/me/…`. Entitlement checks reuse `requireLessonEntitlement` / `requireCourseEntitlement`. The static studio uses Bunny **player.js** (official supported API) with throttled persistence.

## Schema (`lesson-progress`)

| Field | Purpose |
|--------|---------|
| `student`, `course`, `lesson` | Stable relationships |
| `videoRevision` | `bunnyVideoId` (or fallback key) — resume resets when revision changes; completion preserved |
| `lastPositionSeconds` | Last reported scrub head |
| `furthestPositionSeconds` | Monotonic max position (seek cannot reduce) |
| `watchedSeconds` | Capped observed watch time (client deltas + server caps) |
| `completionStatus` | `not_started` \| `in_progress` \| `completed` |
| `completedAt`, `firstStartedAt`, `lastWatchedAt` | Timeline |

**Unique index:** `(student_id, lesson_id)`.

## Entitlement enforcement

All GET/PUT progress routes:

1. Resolve student from HttpOnly session (never trust client `studentId`).
2. `assertActiveStudent`.
3. `requireLessonEntitlement` / `requireCourseEntitlement` (active enrollment, published lesson, learning access).

Revoked/expired enrollments: **no new writes**; historical rows remain.

## API

| Method | Route | Cache |
|--------|--------|--------|
| GET | `/me/lessons/:id/progress` | `private, no-store` |
| PUT | `/me/lessons/:id/progress` | `private, no-store` |
| GET | `/me/courses/:slug/progress` | `private, no-store` |

PUT body: `lastPositionSeconds`, `clientReportedAt` (required), optional `durationSeconds`, `watchedDeltaSeconds`, `playing`, `reason`.

Out-of-order protection: if stored `updatedAt` is newer than `clientReportedAt`, server returns current row without regression.

## Completion policy (proposed)

Default threshold **90%** via `SEHAM_LESSON_COMPLETION_THRESHOLD` (0–1). Requires both:

- `watchedSeconds / duration >= threshold`
- `furthestPositionSeconds / duration >= threshold * 0.85`

Seeking to the end without watch time does **not** complete. Not a certified attendance metric.

## Video replacement

When `bunnyVideoId` changes, `videoRevision` updates; positions reset for the new asset; prior `completed` status is kept unless an explicit reset policy is approved.

## Bunny player integration

- Embed from signed playback route.
- Load `player.js` from Bunny CDN; events: `ready`, `play`, `pause`, `timeupdate`, `seeked`, `ended`, `error`.
- Resume via `setCurrentTime` after `ready` when progress is `in_progress`.
- Completed lessons: no auto-resume at tail; optional **Restart** control.

**Live Bunny:** requires configured signing credentials. **E2E fixture:** `data-seham-player-fixture` on player host — not live provider verification.

## Persistence (client)

- Heartbeat every ~25s while playing.
- Also on pause, seeked, ended, `visibilitychange`, `pagehide`.
- Single in-flight PUT; no localStorage as source of truth.

## Course progress

`completed eligible published lessons / eligible count`. New published lessons reduce percentage until watched. Empty courses → `percentComplete: null` (not 100%).