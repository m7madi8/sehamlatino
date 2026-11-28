# SEHAM Academy OS — Phase 04 Course & Catalog Report

**Date:** 2026-11-28  
**Verdict:** **GO (conditional)** — bilingual catalog operational in Payload admin and public API; **not** commercially ready (no payments, enrollments, or Bunny playback). Browser admin UI **UNVERIFIED** in this run (API smoke on `localhost:3001` verified).

---

## 1. Executive summary

Phase 04 adds **Courses**, **Lessons**, **Academy settings**, **public catalog APIs**, **session cookie isolation**, **incremental PostgreSQL migration**, **idempotent seed import**, and **integration tests**. The approved `seham-studio/` frontend was **not modified**.

---

## 2. Phase 03 verification

| Check | Result |
|-------|--------|
| Postgres (`55432`) | Healthy |
| Users / Students / audit | Preserved |
| Auth routes | Unchanged + cookie isolation |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (warnings only) |
| `npm run test:int` | **17 / 17 pass** |
| `npm run build` | Pass (catalog routes listed) |

---

## 3. Session isolation findings

| Cookie | Purpose |
|--------|---------|
| `seham-admin-token` | Payload config `cookiePrefix: seham-admin` — CMS administrators |
| `seham-student-token` | Academy login/logout via `generatePayloadCookie` + `STUDENT_COOKIE_PREFIX` |

Student API auth resolves **only** `seham-student-token` (`lib/student-auth-cookie.ts`). Admin panel and REST JWT auth read **only** `seham-admin-token` (Payload core behavior).

**Vitest blocker:** `payload.login()` → `jose` `SignJWT` throws `payload must be an instance of Uint8Array` under Vitest/jsdom. Cookie **naming** and student token **parsing** are covered by integration tests; **end-to-end login HTTP** must be verified on a running server (`npm run build && npm run start`).

**Runtime smoke (this session):** `GET /api/academy/v1/courses?locale=en` → **200** on fresh build (`PORT=3001`).

---

## 4. Course collection architecture

- Slug (unique, indexed), localized **AR/EN** title, subtitle, descriptions
- Status: `draft` | `coming_soon` | `published` | `archived`
- Visibility: `private` | `public`
- `purchasable` (default **false** until payment phase)
- Pricing array, access duration group, cover/promotional media
- Admin group **ACADEMY**; REST/GraphQL **create/read denied** to guests (staff only)

---

## 5. Lesson collection architecture

- Required `course` relationship (lessons are the single source of truth for syllabus order)
- Localized title/description, `sortOrder` (unique per course), optional `durationSeconds`
- Bunny fields admin-only; `videoConfigured` derived from `bunnyVideoId`
- Public APIs never return Bunny IDs or private URLs

---

## 6. Pricing model

Integer **minor units** per row: `currency`, `amountMinor`, `enabled`, `acceptedForPayment`.

| Currency | Minor units | Static reference |
|----------|-------------|------------------|
| ILS | 33500 | ₪335 |
| USD | 11000 | $110 |
| EUR | 9500 | €95 (checkout `studio.js` only) |

All rows seeded **display-only** (`acceptedForPayment: false`).

---

## 7. Access duration model

Bachata seed: **`calendar_months` = 12** (12 calendar months, **not** 365 days). Supports `fixed_days` and `lifetime` for future courses. Enrollment snapshots are **Phase 05**.

---

## 8. Localization

Payload `localization`: `ar` (default, RTL), `en`, with fallback. Public API: `?locale=ar|en`.

---

## 9. Publication validation

Hooks enforce slug/pricing/access rules before `published` + `public`. `coming_soon` forces `purchasable: false`. `commercialReady` remains **false** (hard-coded in hooks).

---

## 10. Public API contracts

| Endpoint | Auth | Notes |
|----------|------|-------|
| `GET /api/academy/v1/courses` | Public | `published` + `coming_soon`, public visibility |
| `GET /api/academy/v1/courses/:slug` | Public | Localized detail + display prices |
| `GET /api/academy/v1/courses/:slug/syllabus` | Public | Published lessons only, `playable: false` |

Cache: `public, max-age=60, stale-while-revalidate=120`.

---

## 11. Administrative catalog management

Payload admin groups:

- **ACADEMY** — Courses, Lessons  
- **PEOPLE** — Students  
- **SYSTEM** — Users, Security audit logs, Academy settings  

---

## 12. Bunny integration preparation

Lessons support `bunnyVideoId` / optional `bunnyLibraryId` (staff-only). `videoProvider`: `unconfigured` | `bunny`. No external Bunny calls or signing in Phase 04.

---

## 13. Initial catalog import

Command: `npm run seed:catalog` (idempotent, no overwrite of existing slugs).

| Slug | Status | Lessons |
|------|--------|---------|
| `bachata-lady-style` | `published` | 10 (titles from `online-course.html` / `lesson.html`) |
| `esa-mujer-combination` | `coming_soon` | 0 |
| `son-de-amores-combination` | `coming_soon` | 0 |

**Duration discrepancy:** Static site shows **3.5 hours** and **15–25 min/lesson**, but **no per-lesson runtimes** in HTML — seeds leave `durationSeconds` unset; API `totalDurationSeconds` = **0** until staff enter durations in admin.

---

## 14. Database migrations

`src/migrations/20261128_164322_phase04_catalog.ts` — incremental (courses, lessons, locales, academy settings, audit enum values). Applied with `npm run migrate` on dev DB.

---

## 15. RBAC and security verification

- Guests/students: no Payload REST access to courses/lessons
- Catalog data only via academy API DTOs
- Integration tests: draft hidden, coming-soon not purchasable, Bunny ID not in syllabus JSON

---

## 16. Audit logging

Extended events: `course_created`, `course_published`, `course_archived`, `course_price_changed`, `course_access_policy_changed`, `lesson_published`, `lesson_video_reference_changed`. Subject types: `course`, `lesson`.

---

## 17. Automated tests

**17 passed** — `auth`, `session`, `catalog`, `access`, `api`, `health`.

---

## 18. Browser runtime verification

| Item | Status |
|------|--------|
| Public catalog HTTP (`:3001`) | **Verified** (200 + Bachata in JSON) |
| Payload admin UI (courses/lessons forms) | **UNVERIFIED** (manual: `/admin`) |
| Login cookie isolation in browser | **UNVERIFIED** (recommend manual dual login test) |

---

## 19. Modified / new files (summary)

Backend: `collections/Courses.ts`, `Lessons.ts`, `globals/AcademySettings.ts`, catalog access/hooks/DTOs, `api/academy/v1/courses/*`, `lib/student-auth-cookie.ts`, session/auth cookie prefix, migration, `scripts/seed-catalog.mts`, tests, `docs/FRONTEND_CATALOG_INTEGRATION.md`.

---

## 20. Remaining blockers

1. **Vitest** cannot execute full `payload.login()` JWT sign (jose + test env).
2. **Port 3000** may run an **old** build without catalog routes — restart after deploy.
3. **Lesson durations** not in static copy — operator entry required for accurate `totalDurationSeconds`.
4. **Cover images** not linked in seed (optional media upload in admin).
5. Payments, enrollments, Bunny playback — **Phase 05–06**.

---

## 21. Phase 05 readiness verdict

**GO** — stable course/lesson schema, public catalog contract, and student identity layer ready for **enrollments & personal course library**, provided commercial flags stay off until payment is implemented.