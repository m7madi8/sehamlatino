# Google OAuth Integration Report — Seham Latino

Date: 2026-12-03  
Scope: Student Google Sign-In (Next.js + Payload + Neon)  
Deploy: **not performed**

---

## 1. Implementation results

### Canonical environment variables (unchanged names)

| Variable | Role |
|----------|------|
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth client secret |
| `SERVER_URL` | Base for Google `redirect_uri` |
| `FRONTEND_URL` | Post-login / error redirect host |

No rename required. These are the existing names in `backend/src/lib/env.ts` and `backend/src/lib/google-oauth.ts`.

### What was completed

1. **Backend OAuth** (already present; hardened + fixed for Neon)
   - Start: `GET /api/academy/v1/auth/google`
   - Callback: `GET /api/academy/v1/auth/google/callback`
   - PKCE + HttpOnly state cookies (`Secure` on HTTPS / staging / production)
   - Constant-time state compare
   - ID token verification via Google JWKS
   - Session via JWT cookie (**no password rotation**)
   - Secure linking only when an authenticated student session matches the Google email
   - Students collection only — no admin/CMS elevation
   - Browser-facing OAuth errors redirect to `account.html?auth_error=…`
   - `_verified` + `googleSubject` writes use `payload.db.updateOne` (Payload field updates were rejecting partial updates)

2. **Frontend wiring**
   - Account page Google control uses `api.googleStartUrl()` → `/api/academy/v1/auth/google`
   - Click handler now `preventDefault`s, checks for `503`, then navigates to Google authorize URL
   - Signed-out UI shows the Google control; signed-in hides it
   - `auth_error` query params surface AR/EN messages

3. **Neon**
   - Ran `pnpm run migrate` against the configured Neon database (all academy migrations applied)
   - Verified `students` table query + `googleSubject` field

4. **Secrets**
   - Local `backend/.env` contains Google credentials (presence verified; values never logged or committed)
   - `backend/.env.example` has empty placeholders only
   - `.env` remains gitignored

### Honest verification boundary

Verified by automated smoke scripts and build gates (details below).

**Not claimed:** a full interactive browser OAuth round-trip (human Google consent + live `code` exchange) was not executed in this session. Operators should click **Continue with Google** on `account.html` once the local/proxy stack is running.

---

## 2. Modified files

| File | Change |
|------|--------|
| `backend/src/app/api/academy/v1/auth/google/route.ts` | Secure OAuth cookies |
| `backend/src/app/api/academy/v1/auth/google/callback/route.ts` | State/session/linking/error redirects; DB writes for verify/link |
| `backend/src/lib/google-oauth.ts` | Redirect URI helper + timing-safe compare |
| `backend/src/lib/oauth-cookies.ts` | **New** cookie builder |
| `backend/src/lib/academy-auth.ts` | `issueStudentSessionCookie` (no password overwrite) |
| `backend/src/hooks/students.ts` | Optional Google-link context guard |
| `backend/.env.example` | Empty `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` placeholders |
| `backend/docs/PRODUCTION_ENVIRONMENT.md` | Production `SERVER_URL` guidance for proxy OAuth |
| `backend/docs/FRONTEND_AUTH_INTEGRATION.md` | Linking notes |
| `backend/tests/int/google-oauth-uri.int.spec.ts` | **New** URI/token unit tests |
| `backend/tests/int/google-oauth.int.spec.ts` | **New** route/DB-oriented tests |
| `backend/scripts/smoke-google-oauth.mts` | **New** live smoke |
| `backend/scripts/smoke-google-account-rules.mts` | **New** linking/session smoke |
| `seham-studio/js/academy-integration.js` | Real Google navigation + error display |
| `seham-studio/js/academy-messages.js` | Google/link error copy |
| `seham-studio/account.html` / `en/account.html` | Cache-bust script tags |
| `GOOGLE_OAUTH_INTEGRATION_REPORT.md` | This report |

---

## 3. Required environment variables

```bash
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
SERVER_URL=http://localhost:3000          # local example
FRONTEND_URL=http://localhost:3000        # local example
# Production (Vercel same-origin /api proxy):
# SERVER_URL=https://sehamlatino.com
# FRONTEND_URL=https://sehamlatino.com
# TRUSTED_ORIGINS=https://www.sehamlatino.com,https://admin.sehamlatino.com
```

Optional: `COOKIE_DOMAIN=.sehamlatino.com` only when intentionally sharing cookies across subdomains.

---

## 4. Exact Authorized Redirect URIs

Code formula:

```text
{SERVER_URL}/api/academy/v1/auth/google/callback
```

| Environment | `SERVER_URL` | Authorized Redirect URI |
|-------------|--------------|-------------------------|
| Local (default) | `http://localhost:3000` | `http://localhost:3000/api/academy/v1/auth/google/callback` |
| Production (recommended proxy topology) | `https://sehamlatino.com` | `https://sehamlatino.com/api/academy/v1/auth/google/callback` |

Post-auth browser landing (not a Google redirect URI): `{FRONTEND_URL}/account.html`.

---

## 5. Required Google Cloud settings

- Application type: **Web application**
- Authorized redirect URIs: exactly the rows above for each `SERVER_URL` you run
- Authorized JavaScript origins: **not used** by this server-side PKCE flow; if the Console requires values, use browser origins (`http://localhost:3000`, `https://sehamlatino.com`, etc.)
- Scopes requested by code: `openid email profile`

---

## 6. Security verification

| Control | Verified? |
|---------|-----------|
| PKCE S256 + state cookie | Yes (smoke: start sets PKCE cookie; invalid callback rejected) |
| Constant-time state compare | Yes (unit test) |
| Secure/HttpOnly OAuth cookies | Yes (code + start smoke) |
| ID token JWKS / aud / iss / exp / email_verified | Yes (code path; live Google `code` exchange not exercised) |
| No silent email auto-link | Yes (code + linking design) |
| Link only with matching authenticated session | Yes (code) |
| Conflicting `googleSubject` denied | Yes (code) |
| `googleSubject` not publicly updatable | Yes (smoke: public update blocked) |
| Password preserved after Google link | Yes (smoke: password login after link) |
| Session cookie without password rotation | Yes (smoke) |
| Students only / no admin elevation | Yes (code: `students` collection only) |
| Secrets not committed / not logged | Yes |

---

## 7. Test results

| Check | Result |
|-------|--------|
| `pnpm run typecheck` | **Passed** |
| `pnpm run lint` | **Passed** (0 errors; pre-existing warnings elsewhere) |
| `pnpm run build` | **Passed** (routes include `/api/academy/v1/auth/google` + callback) |
| Vitest DB-free (`google-oauth-uri`, `production-env`, `trusted-origins`, `access-policy`) | **14/14 passed** |
| Vitest `auth.int` / `google-oauth.int` (local Docker Postgres) | **Not run** — Docker engine unavailable |
| Neon migrations | **Applied** (all listed migrations `Ran`) |
| `tsx scripts/smoke-google-oauth.mts` | **VERDICT=ok** — start `302` → `accounts.google.com`, PKCE cookie set, invalid callback → `account.html?auth_error=oauth_state_invalid`, students query OK |
| `tsx scripts/smoke-google-account-rules.mts` | **VERDICT=ok** — link `googleSubject`, block public overwrite, issue session cookie, password login still works |
| Interactive browser Google consent + live code exchange | **Not run** |

---

## 8. Remaining deployment steps (manual)

1. Confirm Google Cloud redirect URI includes production  
   `https://sehamlatino.com/api/academy/v1/auth/google/callback` (and local URI for dev).
2. Set the same `GOOGLE_CLIENT_*` secrets on the **backend** host (never on the static site).
3. Production env:
   - `SERVER_URL=https://sehamlatino.com` (for Vercel `/api` proxy topology)
   - `FRONTEND_URL=https://sehamlatino.com`
   - `TRUSTED_ORIGINS` as needed for www/admin
4. Ensure Vercel rewrites proxy `/api/academy/*` to the live backend.
5. Local smoke UI:
   - Backend on `:3000` (or fullstack proxy on `:3200` with matching `FRONTEND_URL` / `SERVER_URL` strategy)
   - Open `/account.html` → **Continue with Google** → complete consent → land on account session
6. When Docker is available, re-run:
   `pnpm run test:int -- tests/int/auth.int.spec.ts tests/int/google-oauth.int.spec.ts`
7. Do not commit `.env`.

---

## 9. Bottom line

Google Sign-In is **wired and verified** for:

- credentialed authorize redirect,
- callback state rejection,
- Neon schema + student identity rules,
- frontend account Google control,
- typecheck / lint / production build.

Full interactive Google login in a browser remains an **operator smoke step** after the local or production stack is up with matching redirect URIs.
