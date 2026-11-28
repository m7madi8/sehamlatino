# SEHAM Academy OS — Phase 10 Learning Progress Report

**Date:** 2026-11-28  
**Checkpoints prior:** `e124185`, `7f44940`, `ae2f857`

## 1. Executive summary

Phase 10 delivers authoritative **lesson progress** in PostgreSQL, secured Academy APIs, Bunny **player.js** integration with throttled persistence, library and lesson-studio wiring, and Academy OS learning insights. Progress is derived from real playback activity — not fabricated analytics.

## 2. Learning progress architecture

See `backend/docs/LEARNING_PROGRESS_ARCHITECTURE.md`.

## 3. Database schema

- Collection/table: `lesson-progress` / `lesson_progress`
- Migration: `20261128_193928_phase10_learning_progress`
- Unique: `(student_id, lesson_id)`

## 4. Entitlement enforcement

All progress routes use session-derived student identity and `requireLessonEntitlement` / `requireCourseEntitlement`. Revoked enrollments block new writes; historical rows remain.

## 5. Progress API

- `GET/PUT /api/academy/v1/me/lessons/:id/progress`
- `GET /api/academy/v1/me/courses/:slug/progress`
- Library `GET /me/library` enriched with `progress` when `learningAccessAvailable`
- Course studio `GET /me/courses/:slug` includes `courseProgress` and per-lesson `completionStatus`

## 6. Bunny player integration

- Official **player.js** loaded from Bunny CDN
- Events: `ready`, `play`, `pause`, `timeupdate`, `seeked`, `ended`, `error`
- Resume via `setCurrentTime` when progress is in progress
- **Live Bunny verification:** requires signing credentials in environment (same as Phase 06). **Fixture boundary:** `data-seham-player-fixture` on player host for local/E2E without live embed.

## 7. Continue watching

- Library CTA deep-links to `lesson.html?course=…&lesson=…` when continue data exists
- No continue CTA when `learningAccessAvailable` is false

## 8. Cross-device synchronization

PostgreSQL is the source of truth; client throttles PUTs only.

## 9. Completion policy

Default **90%** threshold (`SEHAM_LESSON_COMPLETION_THRESHOLD`) — **proposed**; requires watch time and furthest position, not seek-only.

## 10. Video replacement policy

`videoRevision` = `bunnyVideoId`; revision change resets resume positions; completed status preserved.

## 11–14. Integrations

- **Library:** progress counts, continue watching, last watched (AR/EN messages)
- **Lesson studio:** indicators, course progress line, player persistence
- **Academy OS:** `/os/learning-progress`, student profile section, course edit learning stats

## 15. Security verification

- Cross-student isolation covered in `learning-progress.int.spec.ts`
- Private cache headers on progress responses
- Students cannot mutate via Payload REST (staff-only collection access)

## 16. Performance

Aggregated course progress; no per-timeupdate DB writes; single active player.

## 17. Migration results

`npm run test:migrations:fresh` — **PASS** (includes Phase 10 migration).

## 18. Automated test results

| Gate | Result |
|------|--------|
| `npm run typecheck` | PASS |
| `npm run lint` | 3 pre-existing errors (Academy OS shell effects), 26 warnings |
| `npm run test:int` | **55/55** (incl. 6 new learning-progress tests) |
| `npm run test:migrations:fresh` | PASS |
| `npm run build` | PASS |
| `npm run test:e2e` | **20/20 PASS** |
| `npm run test:e2e:fullstack` | **59/59 PASS** (includes progress PUT in journey) |

## 19. Browser screenshots

Capture under `backend/test-results/fullstack/journey-{ar,en}.png` and Academy OS `/os/learning-progress` after E2E run.

## 20. Modified files (core)

**Backend:** `collections/LessonProgress.ts`, `services/learning-progress.ts`, progress API routes, `library/route.ts`, `me/courses/[slug]/route.ts`, migration, Academy OS pages/nav, `tests/int/learning-progress.int.spec.ts`, `tests/e2e/fullstack-journey.e2e.spec.ts`

**Frontend:** `academy-api.js`, `academy-integration.js`, `academy-player.js`, `academy-messages.js`, `academy-integration.css`, `library.html`, `lesson.html` (+ EN mirrors)

## 21. External integration blockers

- **Live Bunny player:** signing keys required for signed embed + player.js verification in production.
- **Completion threshold:** confirm 90% with client before treating as contractual.

## 22. Phase 11 readiness

**Ready** for operational rollout after: (1) apply migration on shared DB, (2) run fullstack E2E in CI, (3) client approval of completion policy, (4) optional live Bunny smoke test with real credentials.