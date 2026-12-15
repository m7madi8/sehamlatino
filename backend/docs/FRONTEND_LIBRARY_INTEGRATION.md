# Frontend library integration contract (Phase 05 — documentation only)

The approved `seham-studio/` **library** and **lesson** pages are **not wired** in this phase.

## Authentication

All library endpoints require an **active** student session (`seham-student-token`, `credentials: 'include'`).

Base: `{API_ORIGIN}/api/academy/v1`

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/me/library?locale=ar\|en` | Personal course entitlements |
| GET | `/me/courses/:slug?locale=…` | Authorized syllabus metadata |
| GET | `/me/lessons/:id?locale=…` | Authorized single lesson metadata |

## UI states (`library.html` / `en/library.html`)

| State | API signal | UI (future) |
|-------|------------|-------------|
| Unauthenticated visitor | 401 on `/me/library` | Current static “sign in” copy |
| Authenticated, no courses | 200, `library: []` | Empty state — not fake Bachata ownership |
| Active access | `effectiveStatus: "active"`, `learningAccessAvailable: true` | Show owned course card |
| Scheduled | `effectiveStatus: "scheduled"` | “Starts on …” |
| Expired | `effectiveStatus: "expired"` | Read-only history / renew CTA (no playback) |
| Revoked | `effectiveStatus: "revoked"` | Explain access removed |
| Loading | — | Skeleton only during fetch |
| Network error | fetch failure | Retry, no cached entitlements |

## Duration display

Use `course.durationCompleteness`:

- `unknown` — do **not** show “0 hours”; use marketing copy or omit runtime
- `partial` / `verified` — show `totalDurationSeconds` when present

## Lesson page (`lesson.html`)

- Public syllabus remains static or catalog API until entitled
- Protected metadata from `/me/courses/:slug` and `/me/lessons/:id`
- `playable` means the lesson has a configured stream asset; signed playback still requires enrollment + `/playback`
- Never render Bunny IDs in HTML

## Account page

`/me` (auth) + `/me/library` together drive “signed in with courses” vs “signed in, no purchases yet”.

## Explicitly out of scope

- Checkout / payment UI
- Video player / Bunny embed
- Fake “purchased” badges for coming-soon catalog items