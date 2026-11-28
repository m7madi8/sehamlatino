# SEHAM Academy OS — Phase 06 Bunny Stream Security Report

**Project:** Seham Latino Dance Academy  
**Date:** 2026-11-28  
**Verdict — backend implementation:** **READY (conditional)**  
**Verdict — live Bunny playback:** **BLOCKED / UNVERIFIED** (no client signing credentials or test video supplied in this environment)

---

## 1. Executive summary

Phase 06 adds **entitlement-gated**, **short-lived Bunny Stream embed signing** on the academy backend. Students receive signed `embedUrl` values only from `GET /api/academy/v1/me/lessons/:id/playback` after `requireLessonEntitlement()`. Bunny management/signing secrets stay server-only. The static `seham-studio/` learning UI was **not** modified.

---

## 2. Previous phase validation

| Phase | Report / commit | Status |
|-------|-----------------|--------|
| Foundation | `SEHAM_BACKEND_FOUNDATION_REPORT.md` | Validated |
| Auth / RBAC | `SEHAM_AUTHENTICATION_RBAC_REPORT.md` | Validated |
| Catalog | `SEHAM_COURSE_CATALOG_REPORT.md`, `c9acb01` | Validated |
| Enrollments | `SEHAM_ENROLLMENTS_LIBRARY_REPORT.md`, **`a3165a0` (Phase 05 checkpoint)** | Validated |

Phase 05 git checkpoint **exists** (`a3165a0`). Phase 06 work is **uncommitted** (backend only; `seham-studio/` local edits remain unstaged).

---

## 3. Authentication runtime verification

| Check | Result |
|-------|--------|
| Integration: distinct admin/student cookie names | **PASS** (`session.int.spec.ts`) |
| Integration: student login + library with node JWT | **PASS** (`auth-http.int.spec.ts`) |
| Integration: admin cookie does not authorize student playback | **PASS** (`playback.int.spec.ts`) |
| Suspended student playback | **PASS** — `401` at session resolution (`student-auth-cookie` rejects suspended) |
| Same-browser dual admin+student cookie coexistence | **UNVERIFIED** — no automated Playwright dual-session run in this phase |
| Manual `/admin` enrollment grant/revoke walkthrough | **UNVERIFIED** — requires interactive admin credentials/session in browser |

**Production build:** **PASS** (`npm run build`, Next.js 16.4.6).  
**Recommended runtime port:** `3002` if `3000` is occupied (`$env:PORT=3002; npm run start`).

---

## 4. Official Bunny documentation references

- [Stream token authentication (embed view tokens)](https://docs.bunny.net/docs/stream-token-authentication)
- [Signed embeds / player](https://docs.bunny.net/docs/stream/player/signed-embeds)

**Not used in this phase:** Bunny CDN path/HLS token auth (different algorithm and URL shape).

---

## 5. Selected video security mechanism

**Embed View Token Authentication**

```
token = SHA256_HEX(token_security_key + video_id + expires_unix_seconds)
URL   = https://player.mediadelivery.net/embed/{libraryId}/{videoId}?token=…&expires=…
```

Verified against the documentation example vector in `tests/int/bunny-embed-signing.int.spec.ts`.

---

## 6. Server-only configuration

| Variable | Role |
|----------|------|
| `BUNNY_LIBRARY_ID` | Required for playback signing |
| `BUNNY_TOKEN_AUTH_KEY` | Required embed signing key |
| `BUNNY_PLAYBACK_TOKEN_TTL` | Optional TTL (default 3600s, max 14400s) |
| `BUNNY_API_KEY` | Optional — admin metadata sync only |

No `NEXT_PUBLIC_*` Bunny values. `.env.example` documents placeholders only. Backend degrades safely when signing is missing (`bunny_unavailable`).

---

## 7. Protected playback architecture

```
Client → GET /api/academy/v1/me/lessons/:id/playback
       → resolveStudentFromRequest
       → assertActiveStudent
       → authorizeLessonPlayback
            → requireLessonEntitlement (central)
            → issueEmbedPlayback (bunny-stream)
       → jsonOk + Cache-Control: private, no-store
```

Services:

- `backend/src/lib/bunny-playback.ts` — config, signing, TTL cap vs enrollment `expiresAt`
- `backend/src/services/bunny-stream.ts` — playback issuance, optional metadata API
- `backend/src/services/lesson-playback.ts` — entitlement + video readiness gate

---

## 8. Entitlement enforcement

All playback requests delegate to **`requireLessonEntitlement()`** (no duplicate ownership logic). Tests cover: unauthenticated, unenrolled, configured video + missing Bunny env, entitled + signing, post-revocation denial, admin-only cookie denial.

---

## 9. Token lifetime strategy

- Default TTL: **3600s**, clamped **60–14400s** via `BUNNY_PLAYBACK_TOKEN_TTL`
- Expiry capped to **remaining enrollment time** when `expiresAt` is set
- `refreshable: true` — client may re-call the endpoint before expiry; each call re-runs entitlement checks

---

## 10. Revocation limitations

Revoking an enrollment **blocks new** playback credentials immediately (tested). An embed already loaded may continue until the Bunny `expires` timestamp — **not** instant mid-stream kill unless Bunny/player behavior supports it (not verified live).

---

## 11. API contracts

**Student playback**

- `GET /api/academy/v1/me/lessons/:id/playback`
- Success: `{ lessonId, provider: "bunny", embedUrl, expiresAt, refreshable }`
- Errors: `401`, `403` (entitlement), `503` (`video_unconfigured`, `bunny_unavailable`)

**Admin metadata sync** (optional API key)

- `POST /api/academy/v1/admin/lessons/:id/bunny-sync` — staff session; updates verification fields and duration when Bunny returns data

See `backend/docs/FRONTEND_PLAYBACK_INTEGRATION.md`.

---

## 12. Administrative video management

Payload **Lessons** collection: `bunnyVideoId`, optional `bunnyLibraryId`, derived `videoConfigured` / `videoConfigurationStatus`, `videoVerificationStatus`, `videoVerifiedAt`. Bunny IDs are **staff-only** field access. Audit: `lesson_video_reference_changed`, `lesson_video_metadata_synced`.

---

## 13. Metadata synchronization

`fetchBunnyVideoMetadata()` calls Bunny REST when `BUNNY_API_KEY` is set. Duration is updated only from provider `length`. Without API key, verification remains **unverified** (no fabricated durations).

---

## 14. Database migrations

- `20261128_170500_phase06_bunny_lessons.ts` — verification/configuration columns + enums  
- Applied to local test DB via `payload migrate migrate` (with dev-push warning acknowledged)

Existing Phase 03–05 data preserved.

---

## 15. Security test matrix

**Integration tests:** **34/34 PASS** (`npm run test:int`), including:

- Bunny signing vector
- Playback entitlement matrix (7 cases)
- Prior auth, catalog, enrollments, access-policy suites

**Not run in CI this session:** Playwright E2E (`test:e2e`) against a live server.

---

## 16. Actual runtime verification

| Gate | Result |
|------|--------|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS (warnings only, pre-existing) |
| `npm run test:int` | **34/34 PASS** |
| `npm run build` | PASS |
| Route registration | `/api/academy/v1/me/lessons/[id]/playback`, `/api/academy/v1/admin/lessons/[id]/bunny-sync` |

Local authorization workflow is covered by integration tests. HTTP smoke against `next start` was not re-run in this session after build; prior phases used alternate ports when `3000` was busy.

---

## 17. Live Bunny verification status

**BLOCKED** — client `BUNNY_LIBRARY_ID`, `BUNNY_TOKEN_AUTH_KEY`, processed test video, and allowed-domain configuration were not available. Do **not** treat production video as ready until client-side embed playback is verified on `sehamlatino.com`.

---

## 18. Frontend integration contract

Documented in `backend/docs/FRONTEND_PLAYBACK_INTEGRATION.md`. Existing `seham-studio/lesson.html` remains a **preview/locked** UI; Phase 07+ wiring will call the playback endpoint with credentials, single active iframe, optional refresh before `expiresAt`.

---

## 19. Modified / added files (Phase 06, backend)

- `backend/src/lib/bunny-playback.ts`
- `backend/src/services/bunny-stream.ts`
- `backend/src/services/lesson-playback.ts`
- `backend/src/lib/admin-request.ts`
- `backend/src/lib/env.ts` (`resetEnvCacheForTests`)
- `backend/src/collections/Lessons.ts`, `hooks/lessons.ts`
- `backend/src/services/audit-log.ts`
- `backend/src/app/api/academy/v1/me/lessons/[id]/playback/route.ts`
- `backend/src/app/api/academy/v1/admin/lessons/[id]/bunny-sync/route.ts`
- `backend/src/migrations/20261128_170500_phase06_bunny_lessons.ts`, `migrations/index.ts`
- `backend/.env.example`
- `backend/docs/BUNNY_STREAM_SETUP.md`, `backend/docs/FRONTEND_PLAYBACK_INTEGRATION.md`
- `backend/tests/int/playback.int.spec.ts`, `bunny-embed-signing.int.spec.ts`
- `backend/src/payload-types.ts` (generated)

**Unchanged by design:** `seham-studio/*` visual assets (local unstaged edits not part of Phase 06).

---

## 20. Remaining blockers

1. **Live Bunny** embed test with client credentials and domain allowlist  
2. **Browser** dual-session and `/admin` enrollment UI verification  
3. Optional: commit Phase 06 backend snapshot when requested  
4. Commerce / checkout remains **Phase 07** — `purchasable` / `acceptedForPayment` untouched

---

## 21. Client configuration requirements

See **`backend/docs/BUNNY_STREAM_SETUP.md`**: enable embed token auth, set env vars on server, map lesson `bunnyVideoId`, allowlist production domains, rotate keys via env reload.

---

## 22. Phase 07 readiness verdict

**GO (conditional)** — entitlement, catalog, and playback credential issuance are in place for commerce to grant enrollments that unlock `/playback`. Payment provider integration, order lifecycle, and frontend checkout remain out of scope until Phase 07.