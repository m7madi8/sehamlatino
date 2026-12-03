# Authentication & Checkout Security Report — Seham Latino

Date: 2026-12-03  
Scope: Seamless Google authentication gate + protected checkout continuation  
Deploy: **not performed**  
Production migrations: **not performed**

---

## 1. Existing authentication architecture

The academy already used a single student authentication system (no parallel auth introduced):

| Layer | Mechanism |
|-------|-----------|
| Identity store | Payload CMS `students` collection on Neon PostgreSQL |
| Session | Payload JWT in HttpOnly cookie prefix `seham-student` |
| Cookie flags | `HttpOnly`, `SameSite=Lax`, `Secure` when deployed / HTTPS |
| Session TTL | `tokenExpiration`: 14 days (`Students` auth config) |
| Google OAuth | `GET /api/academy/v1/auth/google` → Google → `GET /api/academy/v1/auth/google/callback` |
| OAuth hardening | PKCE S256, HttpOnly state/verifier cookies, JWKS ID-token verify (iss/aud/exp/email_verified), rate limits |
| Checkout API | `POST /api/academy/v1/checkout/sessions` resolves student from session only; rejects client price fields; eligibility + ownership checks |

Staff/admin CMS auth remains separate (`users` / OS). Public Google OAuth creates/links **students only**.

---

## 2. Implemented changes

### Backend

1. **Safe OAuth continuation** (`backend/src/lib/oauth-continue.ts`)
   - Allow-listed relative destinations only (`/checkout.html`, `/en/checkout.html`, library, account, course pages).
   - Rejects absolute URLs, `//` hosts, traversal, and unknown paths.
2. **OAuth start** stores sanitized `?next=` in HttpOnly cookie `seham-oauth-next` (10 minutes).
3. **OAuth callback** resumes to the allow-listed continue path after session issue; clears OAuth cookies.
4. **Cancel / error handling** maps Google `access_denied` (and similar) to `auth_error=oauth_canceled` and redirects to the safe continue path when present.
5. Account linking rules unchanged: match by `googleSubject` first; email match without prior Google link requires an authenticated same-student session (no silent merge on email alone).

### Frontend (`seham-studio`)

1. Premium auth gate modal (`css/auth-gate.css` + dynamic `<dialog>` in `academy-integration.js`).
2. Central purchase gate intercepts checkout-bound links (mobile “سجلي الآن” / “Register Now”, Bachata course CTAs, other checkout anchors) without changing CTA visuals.
3. Desktop `.head-cta` destinations that are **not** checkout (e.g. `online-course.html`, `courses.html`) are preserved and **not** forced into checkout.
4. Checkout page: `is-auth-pending` / `is-auth-blocked` / `is-auth-ready` prevents content flash; unauthenticated visitors get the modal, not checkout UI.
5. After auth: ownership check via `GET /me/courses/:slug` → library if owned; otherwise continue to checkout.
6. Purchase intent in `sessionStorage` (`seham.purchase.intent`, 30 minutes) plus server `seham-oauth-next` cookie during Google redirect.
7. Bilingual copy via `academy-messages.js` (AR/EN), including cancel messaging.

---

## 3. Modified files

| File | Role |
|------|------|
| `backend/src/lib/oauth-continue.ts` | Continue-path allow-list |
| `backend/src/app/api/academy/v1/auth/google/route.ts` | Persist `next` cookie |
| `backend/src/app/api/academy/v1/auth/google/callback/route.ts` | Resume landing + cancel handling |
| `backend/tests/int/oauth-continue.int.spec.ts` | Open-redirect unit tests |
| `backend/scripts/smoke-checkout-auth.mts` | Unauthenticated checkout API smoke |
| `seham-studio/css/auth-gate.css` | Auth modal + checkout flash guard |
| `seham-studio/js/academy-integration.js` | Gate, modal, ownership, checkout guard |
| `seham-studio/js/academy-messages.js` | Auth-gate + cancel copy |
| `seham-studio/js/academy-api.js` | `googleStartUrl(next)` (existing helper used) |
| `seham-studio/{index,online-course,checkout,account}.html` (+ `en/`) | Link `auth-gate.css` + cache-bust scripts |
| `AUTHENTICATION_CHECKOUT_SECURITY_REPORT.md` | This report |

Unchanged by design: header/hero/course/checkout/library visual design, Bunny Stream, payment provider config, webhook handlers, admin dashboard.

---

## 4. Google OAuth configuration requirements

### Environment variables

| Variable | Purpose |
|----------|---------|
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth client secret (**server only**) |
| `SERVER_URL` | Base URL used to build `redirect_uri` |
| `FRONTEND_URL` | Post-login / error redirect host (static site or proxy) |
| `PAYLOAD_SECRET` | Signs student session JWTs |
| `TRUSTED_ORIGINS` | Browser origins for academy API CORS/origin checks |
| `COOKIE_DOMAIN` | Optional shared cookie domain (only if intentionally cross-subdomain) |

Never commit real secrets. Never expose `GOOGLE_CLIENT_SECRET` to the browser.

### Exact callback URLs (Authorized redirect URIs)

Callback path is always:

`{SERVER_URL}/api/academy/v1/auth/google/callback`

| Environment | Callback URL |
|-------------|--------------|
| Local development | `http://localhost:3000/api/academy/v1/auth/google/callback` |
| Production (canonical domain) | `https://sehamlatino.com/api/academy/v1/auth/google/callback` |
| Production www (if used as `SERVER_URL`) | `https://www.sehamlatino.com/api/academy/v1/auth/google/callback` |
| Vercel deployment URL (when that host is `SERVER_URL`) | `https://<vercel-app>.vercel.app/api/academy/v1/auth/google/callback` |

Also register matching **Authorized JavaScript origins** for the frontend hosts that initiate sign-in.

**Important:** `redirect_uri` is derived from `SERVER_URL` only. Production must set `SERVER_URL` to the host Google has allow-listed (typically the API/proxy host that serves `/api/academy/...`).

---

## 5. Session persistence mechanism

| Property | Behavior |
|----------|----------|
| Cookie name prefix | `seham-student` (Payload-generated cookie) |
| Storage | HttpOnly cookie — **not** `localStorage` |
| SameSite | `Lax` |
| Secure | Enabled in deployed environments / HTTPS `SERVER_URL` |
| Expiration | 14 days from issue (`tokenExpiration`) |
| Renewal | Fresh JWT issued on password login and Google OAuth success; `lastLoginAt` updated on OAuth issue |
| Logout | `POST /api/academy/v1/auth/logout` clears/expires student cookie |
| Validation | Every protected API call resolves student from cookie via Payload auth — client flags are never trusted |

Refresh, multi-tab, and browser reopen retain the session while the cookie remains valid.

---

## 6. Checkout protection

### Frontend

- Checkout navigation gated before navigation.
- `body.page-checkout` content hidden until `is-auth-ready`.
- Direct `/checkout.html` access without session opens auth gate (no checkout render).
- Submit path re-checks session + ownership.

### Backend

- `POST /api/academy/v1/checkout/sessions` requires authenticated active student (`auth_required` / 401).
- Student identity taken from session, never from a client-supplied user id.
- Course, availability, price, and currency validated server-side.
- Client `amountMinor` / `totalMinor` rejected (tamper protection).
- Pending-order and already-enrolled handled via existing commerce eligibility.
- Payment webhooks remain signature-verified and independent of student cookies (untouched in this work).

---

## 7. Database persistence & account linking

| Concern | Implementation |
|---------|----------------|
| Find existing | `googleSubject` equality first |
| Create | New `students` row only when no subject/email account exists |
| Duplicate prevention | Unique identity via Google `sub`; email collision without link → `oauth_link_required` |
| Linking | Only when authenticated session student id + verified email match |
| Role | Student collection only — no admin privileges |
| Tokens stored | ID token verified then discarded; no Google access/refresh tokens persisted |
| Purchases / progress | Existing enrollments and lesson progress unchanged |

---

## 8. Test results

### Automated / smoke (this session)

| Check | Result |
|-------|--------|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (0 errors; pre-existing warnings only) |
| `npm run build` | Pass |
| `vitest` `oauth-continue.int.spec.ts` | Pass (3) |
| `vitest` `google-oauth-uri.int.spec.ts` | Pass (2) |
| `smoke-google-oauth.mts` | Pass — start 302 to Google + PKCE cookie; invalid callback guarded; students query OK |
| `smoke-checkout-auth.mts` | Pass — unauthenticated checkout → **401** `auth_required` |
| `vitest` `google-oauth.int.spec.ts` (DB via local Docker Postgres `55432`) | **Not run** — local Docker Postgres unavailable; intentionally not creating test students on the configured Neon database |

### Manual browser scenarios

| # | Scenario | Status |
|---|----------|--------|
| 1–3 | Unauthenticated desktop/mobile/Bachata CTAs open auth gate | Implemented — **not live-browser verified in this session** |
| 4 | Google success resumes purchase flow | Implemented — **not live-browser verified** |
| 5 | Authenticated student goes straight to checkout | Implemented — **not live-browser verified** |
| 6–7 | Refresh / reopen browser keeps session | Relies on existing 14-day HttpOnly cookie — **not re-verified interactively** |
| 8 | Direct checkout URL blocked for guests | Implemented (FE gate) — **not live-browser verified** |
| 9 | Direct checkout API without auth rejected | **Verified by smoke** (401) |
| 10 | Owner redirected to library | Implemented via `getMyCourse` — **not live-browser verified** |
| 11 | Duplicate accounts prevented | Covered by existing OAuth linking rules + prior smokes |
| 12 | Google cancel handled | Implemented (`oauth_canceled`) — **not live-browser verified** |
| 13–14 | Expired session / logout | Existing session architecture; logout cookie expiry unchanged |
| 15–16 | AR/EN + layout unchanged | Copy via messages; CTA visuals untouched |
| 17 | No admin via public Google | Architecture: students collection only |
| 18 | Payment webhooks unaffected | No webhook files modified |
| 19 | Course access / progress intact | No enrollment/progress schema or mutation changes |

### Honest live OAuth boundary

**Live interactive Google consent + code exchange was not executed in a browser in this session.**

Smoke confirmed the authorize redirect targets `accounts.google.com` with PKCE cookies when `GOOGLE_CLIENT_*` are non-empty. Operators must confirm those values are **real** Google Cloud OAuth credentials (not placeholders) and complete one full browser round-trip on local/proxy and production after deploy.

---

## 9. Security verification summary

| Control | Status |
|---------|--------|
| No parallel auth system | Met |
| HttpOnly session cookies | Met |
| No auth tokens in `localStorage` | Met |
| PKCE + state cookies | Met |
| ID token iss/aud/exp/email_verified | Met |
| Open-redirect protection on `next` | Met + unit tested |
| Checkout API auth required | Met + smoke tested |
| Server-side price integrity | Met (existing) |
| No admin elevation via Google | Met |
| Client secret not exposed to browser | Met |
| Secrets not committed | Met (`.env` gitignored; report omits secret values) |

---

## 10. Remaining deployment requirements

1. Set production `SERVER_URL` / `FRONTEND_URL` / `TRUSTED_ORIGINS` to the live hosts.
2. Place real `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in Vercel (or host) env — never in git.
3. Register exact production (and preview, if used) callback URLs in Google Cloud Console.
4. Confirm cookie domain strategy if API and static site differ by subdomain (`COOKIE_DOMAIN` only if deliberately shared).
5. Deploy backend + static studio assets together so `auth-gate` CSS/JS cache-bust lands with API continuation support.
6. After deploy: one human Google sign-in from Arabic + English checkout paths.

---

## 11. Remaining blockers

1. **Live browser Google OAuth** not verified here — required before claiming production auth works end-to-end.
2. **Local Docker Postgres down** — DB-backed Vitest OAuth suite skipped; use an isolated test DB / Neon branch before running student-creating integration tests.
3. Confirm local/production `GOOGLE_CLIENT_*` are real credentials matching the Google Cloud client that allow-lists the callback URLs above.
4. No automatic deploy was performed (per mandate).

---

## 12. Distinction: implemented vs verified

| Category | Meaning in this report |
|----------|------------------------|
| **Implemented** | Code and wiring present in the repository |
| **Automated verification** | typecheck, lint, build, allow-list unit tests, non-destructive OAuth/checkout smokes |
| **Real Google OAuth browser testing** | **Not completed in this session** — do not treat live enrollment via Google as proven until an operator completes consent + callback + checkout resume on the target environment |
