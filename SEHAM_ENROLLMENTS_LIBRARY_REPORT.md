# SEHAM Academy OS — Phase 05 Enrollments & Library Report

**Date:** 2026-11-28  
**Verdict:** **GO (conditional)** — entitlements operational via manual admin grants and student APIs; **Payload `/admin` browser walkthrough UNVERIFIED** in this run; dual-cookie browser matrix **partially verified** (HTTP integration tests, not manual browser).

---

## 1. Executive summary

Phase 05 adds **`enrollments`**, a **central entitlement service**, student APIs **`/me/library`**, **`/me/courses/:slug`**, **`/me/lessons/:id`**, access-policy **snapshots**, calendar-month expiry math, audit events, and **26/26** integration tests. `seham-studio/` unchanged.

**Git:** Phase 04 checkpoint commit `c9acb01` (backend only; no `seham-studio`). Phase 05 changes are uncommitted unless you ask for a commit.

---

## 2. Previous phase verification

| Item | Result |
|------|--------|
| Phase 04 code vs reports | Confirmed in repo |
| Phase 04 migration | `20261128_164322_phase04_catalog` applied |
| Duration misleading zeros | Fixed: `durationCompleteness` + nullable `totalDurationSeconds` on public & library APIs |
| `payload.login` in Vitest/jsdom | **Root cause:** jose `SignJWT` + `trackStudentLogin` partial `update` validation — fixed hooks; **node** tests in `auth-http.int.spec.ts` pass |

---

## 3. Authentication runtime findings

| Cookie | Role |
|--------|------|
| `seham-admin-token` | Payload CMS administrators |
| `seham-student-token` | Academy students |

**Verified (automated):**

- `payload.login()` in **Node** Vitest (`auth-http.int.spec.ts`)
- Login route returns `seham-student-token`
- Minted student cookie authorizes `/me/library`

**Not verified in this session:**

- Same-browser manual admin + student dual login/logout matrix
- Live `/admin` UI course/enrollment screens

**Blocker classification:** Manual admin/browser checks are **documented gaps**, not authorization defects in code paths covered by tests.

---

## 4. Enrollment architecture

- Collection: `enrollments` (ACADEMY group)
- Relationships: `students`, `courses`, `users` (grantedBy / revokedBy)
- Sources: `manual` operational; `purchase` | `gift` | `migration` reserved (creation rejected)
- No student-created enrollments; delete disabled (history preserved)

---

## 5. Enrollment lifecycle

**Persisted:** `scheduled` | `active` | `revoked`  
**Effective (computed UTC on each request):** `scheduled` | `active` | `expired` | `revoked`

Expired access does **not** require cron — `expiresAt` compared at request time.

---

## 6. Access-policy snapshots

On grant, copies course `accessDuration` into `accessPolicySnapshot` and computes `expiresAt` via `addCalendarMonthsUTC` / fixed days / lifetime (`null` expiry).

Tests: Jan 31 → Feb 28/29, 12-month Bachata snapshot, exact expiry boundary (`access-policy.int.spec.ts`).

---

## 7. Duplicate prevention

Hook blocks second **scheduled/active** enrollment for same student+course pair. Historical expired/revoked rows remain for renewals (future payment idempotency via `sourceReference`).

---

## 8. Central entitlement service

`src/services/entitlement.ts`:

- `getStudentCourseEntitlement`, `requireCourseEntitlement`, `requireLessonEntitlement`, `getStudentLibrary`
- Student ID from **validated session only** (never request body)
- Catalog visibility ≠ learning access (archived/hidden courses still learnable with active enrollment)

---

## 9. Personal library API

`GET /api/academy/v1/me/library` — active student session, localized, private cache.

Returns enrollment metadata + course card fields including `durationCompleteness`.

---

## 10. Protected lesson access

`GET /api/academy/v1/me/courses/:slug` — lessons list, no Bunny fields, `playable: false`  
`GET /api/academy/v1/me/lessons/:id` — cross-course ID rejected by entitlement chain

---

## 11. Administrative workflows

Payload admin: create enrollment (manual source), set `startsAt`, view computed `expiresAt` / snapshot, extend via `expiresAt` update, revoke via `status=revoked` + reason.

Audit: `enrollment_granted`, `enrollment_extended`, `enrollment_revoked`.

---

## 12. Collection access controls

| Role | Enrollments |
|------|-------------|
| Guest | Denied |
| Student | Read own only (Payload); no create/update |
| Admin/Owner | Full staff operations |

GraphQL mutations disabled on enrollments (same as courses/lessons).

---

## 13. Database migrations

`20261128_165341_phase05_enrollments.ts` — enrollments table, indexes, audit enum `enrollment` value.

---

## 14. Audit logging

New events + `subjectType: enrollment` (DB enum migrated).

---

## 15. Frontend integration contract

See [`backend/docs/FRONTEND_LIBRARY_INTEGRATION.md`](backend/docs/FRONTEND_LIBRARY_INTEGRATION.md). Static library still disclaims real purchase state — correct until wiring phase.

---

## 16. Future payment fulfillment contract

```
Verified payment (Phase 07+)
  → order record (authoritative)
  → fulfillment service with idempotent sourceReference
  → enrollment create (source=purchase)
  → student library reflects access
```

No change to `purchasable`, `commercialReady`, or `acceptedForPayment` in Phase 05.

---

## 17. Future Bunny integration contract

```
Authenticated student
  → GET playback intent (Phase 06)
  → requireLessonEntitlement()
  → Bunny signed token (short TTL)
  → player
```

Lesson IDs never exposed on public catalog; Phase 05 returns `playable: false`.

---

## 18. Automated test results

| Suite | Result |
|-------|--------|
| `npm run test:int` | **26 passed**, 0 skipped |
| `access-policy.int.spec.ts` | 4 passed |
| `enrollments.int.spec.ts` | 3 passed (full grant → library → lesson → revoke) |
| `auth-http.int.spec.ts` | 2 passed (node login + cookie) |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (pre-existing warnings) |
| `npm run build` | Pass |

---

## 19. Actual E2E verification

**Verified:** Full entitlement workflow via integration tests against real Postgres (grant, library, course, lesson, revoke).

**Not verified:** Interactive browser `/admin` enrollment forms; dual-session manual cookie lab on port 3000 (stale process risk — use fresh `npm run build && PORT=3002 npm run start`).

---

## 20. Modified files (summary)

New: `Enrollments` collection, enrollment access/hooks/queries, `entitlement.ts`, access-policy & lifecycle libs, `course-duration.ts`, me/library routes, migrations `phase05`, tests, docs.

Updated: `catalog-stats`, `catalog-dto`, public course APIs, `students` login hook, audit types, `payload.config`.

---

## 21. Remaining blockers

1. Manual admin UI + dual-cookie browser verification  
2. Per-lesson `durationSeconds` still unset in seed → library shows `durationCompleteness: unknown`  
3. Student Payload REST read of enrollments (students use academy APIs in practice)  
4. Automated Playwright admin grant flow (optional)

---

## 22. Phase 06 readiness verdict

**GO (conditional)** — `requireLessonEntitlement` is the Bunny playback gate. Implement signing only after entitlement checks and short-lived tokens.