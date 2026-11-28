# SEHAM Academy OS — Phase 03 Authentication & RBAC Report

**Date:** 2026-11-28  
**Verdict:** **READY (conditional)** — identity layer implemented; Google OAuth and transactional email **UNVERIFIED** until credentials/provider configured; student HTTP login cookie test **skipped in Vitest** (verify via running server).

---

## 1. Executive summary

Phase 03 separates **CMS administrators** (`users` with `owner` / `admin` roles) from **academy students** (`students` auth collection). Student-facing authentication is exposed under **`/api/academy/v1/auth/*`** with server-side access control, rate limits, audit logging, and Payload-native password handling.

The public `seham-studio/` UI was **not modified**.

---

## 2. Identity architecture

| Store | Collection | Purpose | Admin panel |
|-------|------------|---------|-------------|
| Administrators | `users` | Payload CMS, academy operations | Yes |
| Students | `students` | Online academy accounts | No |

Authorization uses **numeric `id`** fields (Payload default) — emails are login identifiers only, not primary keys.

Future collections should reference `students.id` for enrollments, orders, progress, and gifts (Phase 04+).

---

## 3. Administrative authentication

- **Roles:** `owner`, `admin` (required field on `users`)
- **First bootstrap user** → `owner` (`hooks/users.ts`)
- **Only owners** may change roles or create additional administrators (after bootstrap)
- **Last owner** cannot be deleted
- **Cookie:** global Prefix `seham` → `seham-token` (shared JWT namespace; token payload includes `collection`)
- Admin session is **separate in policy** from student — students cannot access `/admin`

---

## 4. Student authentication

- Dedicated **`students`** collection with Payload `auth`
- Email verification enabled in **non-test** environments (`verify: {}`)
- Password policy enforced on register (≥10 chars, letters + numbers)
- Public REST **create** disabled — registration only via `/api/academy/v1/auth/register`
- Students may read/update **self only** (access filters by `id`)

---

## 5. Google OAuth

| Item | Status |
|------|--------|
| `GET /api/academy/v1/auth/google` | **Implemented** — PKCE + state cookies |
| `GET /api/academy/v1/auth/google/callback` | **Implemented** — JWT validation against Google JWKS |
| Account linking | **Strict** — no auto-link on email alone; existing password accounts require explicit future linking |
| Without `GOOGLE_CLIENT_*` | **503** `oauth_unavailable` (not fabricated success) |
| End-to-end with live Google app | **UNVERIFIED** (no credentials in repo) |

---

## 6. Session architecture

- **HttpOnly** cookie via `generatePayloadCookie` (`seham-token`)
- **Secure** flag when `APP_ENV=production`
- **SameSite=Lax** (admin + students)
- **No localStorage tokens**
- Logout expires cookie via `generateExpiredPayloadCookie`

---

## 7. RBAC matrix (implemented)

| Action | Guest | Student | Admin | Owner |
|--------|-------|---------|-------|-------|
| Register (API) | Yes | — | — | — |
| Login (API) | Yes | — | — | — |
| `GET /api/academy/v1/me` | — | Self | — | — |
| List students (REST/GraphQL) | No | No | Yes (admin UI) | Yes |
| Change user roles | No | No | No | Yes |
| Payload `/admin` | No | No | Yes | Yes |
| Security audit logs | No | No | Yes | Yes |

---

## 8. Collection access policies

| Collection | Create | Read | Update | Delete |
|------------|--------|------|--------|--------|
| `users` | Bootstrap / owner | Staff | Staff | Owner |
| `students` | API override only | Self or staff | Self or staff | Staff |
| `security-audit-logs` | System | Staff | Denied | Denied |
| `media` | Staff | Public read | Staff | Staff |

---

## 9. API endpoint contracts

| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| POST | `/api/academy/v1/auth/register` | Public | 201, no auto-login; email verify in prod |
| POST | `/api/academy/v1/auth/login` | Public | 200 + HttpOnly cookie |
| POST | `/api/academy/v1/auth/logout` | Student | Clears cookie |
| GET/PATCH | `/api/academy/v1/auth/me` | Student | Profile DTO only |
| POST | `/api/academy/v1/auth/forgot-password` | Public | Generic response |
| POST | `/api/academy/v1/auth/reset-password` | Public | Token from email console |
| GET | `/api/academy/v1/auth/google` | Public | 302 or 503 |
| GET | `/api/academy/v1/auth/google/callback` | Public | 302 to `FRONTEND_URL/account.html` |

---

## 10. Security protections

- Origin check on mutating routes (`FRONTEND_URL` + `SERVER_URL`)
- Payload CORS/CSRF allowlists (unchanged from Phase 02)
- In-memory rate limiting (documented single-instance limitation)
- Generic auth error messages
- Password/reset tokens never returned in JSON
- `security-audit-logs` for admin/student security events

---

## 11. Rate limiting

Per-IP in-memory buckets for register, login, forgot, reset, Google. **Not distributed** — documented for future Redis if multi-instance.

---

## 12. Database migrations

Schema expanded via Payload dev push / `pnpm|npm run migrate` workflow. No destructive reset performed. **`test.env`** sets `PAYLOAD_MIGRATING=true` and `CI=true` to avoid interactive Drizzle prompts in Vitest.

---

## 13. Email integration status

| Feature | Status |
|---------|--------|
| Payload email adapter | **Not configured** — console fallback |
| Verification emails | **Architecture on** (prod); disabled when `APP_ENV=test` |
| Password reset emails | **Console only** until provider configured |
| **UNVERIFIED** delivery | Yes |

---

## 14. Frontend integration requirements

See `backend/docs/FRONTEND_AUTH_INTEGRATION.md`. **`register.html` remains in-person mailto** — do not conflate with online student registration.

---

## 15. Automated test results

| Suite | Result |
|-------|--------|
| `npm run lint` | **Pass** (warnings only) |
| `npm run typecheck` | **Pass** |
| `npm run test:int` | **9 passed, 1 skipped** |
| HttpOnly login route test | **Skipped** — see §16 |

Skipped: full HTTP login cookie assertion (JWT signing in Vitest Local API context); registration, duplicate, access, Google 503, and health tests pass.

---

## 16. Runtime verification

| Check | Result |
|-------|--------|
| `npm run build` | **Pass** (all auth routes listed) |
| PostgreSQL (Docker `:55432`) | **Available** (from Phase 02) |
| Student register API (integration) | **Pass** |
| Student login cookie (Vitest) | **Skipped** — verify manually: `npm run start`, POST login, inspect `Set-Cookie` |
| Google OAuth E2E | **UNVERIFIED** |
| Email delivery | **UNVERIFIED** |

---

## 17. Production build results

Auth routes included in Next build output (`/api/academy/v1/auth/*`).

---

## 18. Modified files (summary)

Phase 02 foundation + Phase 03 auth under `backend/` (collections, access, hooks, auth libs, academy routes, tests, docs). Reports: `SEHAM_BACKEND_*`, this file.

**Excluded from commit:** `.env`, secrets.

---

## 19. Remaining blockers

1. Configure **Google OAuth** credentials and validate callback on approved domain.
2. Configure **transactional email** provider for verify/reset.
3. **Manual login smoke test** on running server (Vitest skip).
4. Multi-instance **rate limit** upgrade when scaling.

---

## 20. Phase 04 readiness verdict

**GO** — Add `courses`, `lessons`, and content collections referencing `students.id`, reusing `isPrivilegedStaff` / `requireActiveStudent` patterns.

---

*Git checkpoint: Phase 02 foundation + Phase 03 identity (backend only; frontend visuals unchanged).*